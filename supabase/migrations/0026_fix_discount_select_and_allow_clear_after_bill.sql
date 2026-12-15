-- ---------------------------------------------------------------------------
-- Let service staff clear a table once its bill has been requested, instead of
-- requiring the order to already be COMPLETED/CANCELLED/WRITTEN_OFF.
--
-- The order itself is left in BILL_REQUESTED (not force-completed) so billing
-- staff can still generate_invoice()/record_payment() on it afterwards --
-- those only check order_status, not table_id/table status. Its table_id is
-- detached (set to null) so the table can immediately be reused by a new
-- order without the old, already-billed order and the new one colliding on
-- the same table_id in listOrderForTable/listActiveOrdersForTables (both key
-- off table_id, not table status).
-- ---------------------------------------------------------------------------

create or replace function public.close_table(p_table_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table record;
  v_blocking_count integer;
begin
  select * into v_table from public.restaurant_tables where id = p_table_id for update;
  if v_table.id is null then
    raise exception 'Table not found';
  end if;
  if not public.is_active_staff(v_table.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;

  select count(*) into v_blocking_count from public.orders
  where table_id = p_table_id and order_status not in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF', 'BILL_REQUESTED');

  if v_blocking_count > 0 then
    raise exception 'Table has order(s) still being prepared or served; request the bill first';
  end if;

  update public.orders
  set table_id = null
  where table_id = p_table_id and order_status = 'BILL_REQUESTED';

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null, reserved_until = null, updated_at = now()
  where id = p_table_id;
end;
$$;
