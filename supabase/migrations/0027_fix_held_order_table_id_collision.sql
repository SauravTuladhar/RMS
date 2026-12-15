-- ---------------------------------------------------------------------------
-- hold_order_and_release_table freed the table but left the held order's
-- table_id pointing at it. If that table was then reseated with a new order
-- before the held one was resumed, two orders shared one table_id --
-- listOrderForTable/listActiveOrdersForTables (both keyed on table_id, not
-- table status) had no reliable way to tell them apart: the former guesses
-- "most recent", the latter (a plain Map keyed by table_id) could silently
-- pick whichever one the query happened to return last.
--
-- held_table_id already records which table an order was held from, so
-- table_id itself can simply be cleared -- resume_held_order already
-- overwrites it unconditionally when the order is reseated.
-- ---------------------------------------------------------------------------

create or replace function public.hold_order_and_release_table(
  p_order_id uuid,
  p_minutes integer default 60,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.table_id is null then
    raise exception 'Only dine-in orders can be held';
  end if;
  if v_order.order_status not in ('SERVED', 'BILL_REQUESTED') then
    raise exception 'Order must be served or have a bill requested before it can be held (currently %)', v_order.order_status;
  end if;
  if p_minutes is null or p_minutes <= 0 then
    raise exception 'Hold duration must be a positive number of minutes';
  end if;

  update public.orders
  set held_until = now() + (p_minutes || ' minutes')::interval,
      held_note = p_note,
      held_at = now(),
      held_table_id = v_order.table_id,
      table_id = null
  where id = p_order_id;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = v_order.table_id;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'HOLD', 'order', p_order_id,
    jsonb_build_object('minutes', p_minutes, 'note', p_note));
end;
$$;
