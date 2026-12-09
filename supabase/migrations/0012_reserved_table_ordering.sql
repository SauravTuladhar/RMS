-- Let staff seat a RESERVED table's arriving guest and go straight into ordering, the
-- same flow as an AVAILABLE walk-in. Body is otherwise unchanged from 0011's copy of
-- create_order_with_items.

create or replace function public.create_order_with_items(
  p_table_id uuid,
  p_customer_name text,
  p_customer_count integer,
  p_order_type public.order_type,
  p_items jsonb,
  p_notes text default null,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant_id uuid;
  v_table record;
  v_table_number text;
  v_existing_order_id uuid;
  v_order_id uuid;
  v_batch_id uuid;
  v_seq bigint;
  v_order_number text;
begin
  v_restaurant_id := public.current_restaurant_id();
  if not public.is_active_staff(v_restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to create orders';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_order_id from public.orders
    where restaurant_id = v_restaurant_id and create_idempotency_key = p_idempotency_key;
    if v_existing_order_id is not null then
      return v_existing_order_id;
    end if;
  end if;

  if p_order_type = 'DINE_IN' then
    if p_table_id is null then
      raise exception 'A table is required for a dine-in order';
    end if;

    select * into v_table from public.restaurant_tables
    where id = p_table_id and restaurant_id = v_restaurant_id
    for update;

    if v_table.id is null then
      raise exception 'Table not found';
    end if;
    if v_table.status not in ('AVAILABLE', 'RESERVED') then
      raise exception 'Table % is not available (status %)', v_table.table_number, v_table.status;
    end if;
    v_table_number := v_table.table_number;
  end if;

  select next_order_sequence into v_seq from public.restaurant_settings
  where restaurant_id = v_restaurant_id
  for update;

  v_order_number := 'ORD-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');

  update public.restaurant_settings
  set next_order_sequence = next_order_sequence + 1
  where restaurant_id = v_restaurant_id;

  insert into public.orders (
    restaurant_id, order_number, table_id, waiter_id, customer_name, customer_count,
    order_type, notes, create_idempotency_key
  ) values (
    v_restaurant_id, v_order_number, p_table_id, auth.uid(), p_customer_name, p_customer_count,
    p_order_type, p_notes, p_idempotency_key
  )
  returning id into v_order_id;

  insert into public.order_batches (order_id, batch_number, created_by)
  values (v_order_id, 1, auth.uid())
  returning id into v_batch_id;

  perform public.insert_priced_order_items(v_restaurant_id, v_order_id, v_batch_id, p_items);
  perform public.recompute_order_totals(v_order_id);

  if p_order_type = 'DINE_IN' then
    update public.restaurant_tables
    set status = 'OCCUPIED', current_customer_count = p_customer_count
    where id = p_table_id;
  end if;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
  values (
    v_restaurant_id, 'CHEF', 'NEW_ORDER', 'New order ' || v_order_number,
    coalesce(v_table_number, p_order_type::text), v_order_id, p_table_id
  );

  perform public.write_audit_log(v_restaurant_id, auth.uid(), 'CREATE', 'order', v_order_id,
    jsonb_build_object('order_number', v_order_number));

  return v_order_id;
end;
$$;
