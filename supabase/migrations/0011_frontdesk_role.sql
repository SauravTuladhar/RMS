-- Add FRONTDESK: a fifth staff role for front-of-house staff who seat guests and run
-- the floor, but shouldn't get table-setup (restaurant_tables CRUD) or discount-code
-- authoring power. Scope was confirmed against the existing WAITER boundary, which
-- already matches exactly: operate tables (seat/order/hold/merge/clear) but not set
-- them up, apply discounts but not define them, mark items Served but never
-- force-close an order with an outstanding balance. So every RPC/policy that currently
-- allow-lists WAITER alongside OWNER/ADMIN for one of those operational actions gets
-- FRONTDESK added too; force_close_order, billing, menu, and table-setup policies are
-- deliberately left untouched (OWNER/ADMIN only, as before).

alter type public.app_role add value if not exists 'FRONTDESK';

-- discounts: FRONTDESK may read active discounts to apply one at order time, same as
-- WAITER. Only OWNER/ADMIN may still define them (unchanged).
drop policy if exists discounts_select on public.discounts;
create policy discounts_select on public.discounts for select
  using (public.is_active_staff(restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- Bodies below are unchanged from 0009_rpc_functions.sql / 0010_table_lifecycle_and_
-- enhancements.sql except for adding 'FRONTDESK' to the WAITER/OWNER/ADMIN role-check
-- arrays (and, in update_order_item_status, a FRONTDESK branch identical to WAITER's).
-- ---------------------------------------------------------------------------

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
    if v_table.status <> 'AVAILABLE' then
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

create or replace function public.add_order_batch(
  p_order_id uuid,
  p_items jsonb,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_existing_batch_id uuid;
  v_batch_id uuid;
  v_next_batch_number integer;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to modify this order';
  end if;
  if v_order.order_status in ('BILL_REQUESTED', 'COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Cannot add items to a % order', v_order.order_status;
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_batch_id from public.order_batches
    where order_id = p_order_id and create_idempotency_key = p_idempotency_key;
    if v_existing_batch_id is not null then
      return v_existing_batch_id;
    end if;
  end if;

  select coalesce(max(batch_number), 0) + 1 into v_next_batch_number
  from public.order_batches where order_id = p_order_id;

  insert into public.order_batches (order_id, batch_number, created_by, create_idempotency_key)
  values (p_order_id, v_next_batch_number, auth.uid(), p_idempotency_key)
  returning id into v_batch_id;

  perform public.insert_priced_order_items(v_order.restaurant_id, p_order_id, v_batch_id, p_items);
  perform public.recompute_order_totals(p_order_id);
  perform public.recompute_order_status(p_order_id);

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
  values (
    v_order.restaurant_id, 'CHEF', 'NEW_ORDER', 'New items on order ' || v_order.order_number,
    'Batch ' || v_next_batch_number, p_order_id, v_order.table_id
  );

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'ADD_BATCH', 'order', p_order_id,
    jsonb_build_object('batch_number', v_next_batch_number));

  return v_batch_id;
end;
$$;

create or replace function public.update_order_item_status(
  p_order_item_id uuid,
  p_new_status public.order_item_status
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item record;
  v_order record;
  v_role public.app_role;
  v_allowed boolean := false;
begin
  select * into v_item from public.order_items where id = p_order_item_id;
  if v_item.id is null then
    raise exception 'Order item not found';
  end if;
  select * into v_order from public.orders where id = v_item.order_id;

  v_role := public.current_role();
  if not public.is_active_staff(v_item.restaurant_id, array['CHEF', 'WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Cannot change items on a % order', v_order.order_status;
  end if;

  if v_role in ('OWNER', 'ADMIN') then
    v_allowed := true;
  elsif v_role = 'CHEF' then
    v_allowed := (v_item.status, p_new_status) in (
      ('NEW', 'ACCEPTED'), ('ACCEPTED', 'PREPARING'), ('PREPARING', 'READY'),
      ('NEW', 'CANCELLED'), ('ACCEPTED', 'CANCELLED'), ('PREPARING', 'CANCELLED')
    );
  elsif v_role in ('WAITER', 'FRONTDESK') then
    v_allowed := (v_item.status, p_new_status) = ('READY', 'SERVED');
  end if;

  if not v_allowed then
    raise exception 'Cannot transition item from % to % as %', v_item.status, p_new_status, v_role;
  end if;

  update public.order_items set status = p_new_status where id = p_order_item_id;
  perform public.recompute_order_status(v_item.order_id);

  if p_new_status = 'READY' then
    insert into public.notifications (restaurant_id, recipient_id, type, title, body, related_order_id, related_table_id)
    values (
      v_item.restaurant_id, v_order.waiter_id, 'ORDER_READY',
      v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id
    );
  end if;
end;
$$;

create or replace function public.request_bill(p_order_id uuid)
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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Order is already %', v_order.order_status;
  end if;

  update public.orders set order_status = 'BILL_REQUESTED' where id = p_order_id;
  if v_order.table_id is not null then
    update public.restaurant_tables set status = 'BILL_REQUESTED' where id = v_order.table_id;
  end if;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
  select v_order.restaurant_id, r, 'BILL_REQUESTED', 'Bill requested for ' || v_order.order_number,
         'Table ' || coalesce((select table_number from public.restaurant_tables where id = v_order.table_id), '-'),
         v_order.id, v_order.table_id
  from unnest(array['OWNER', 'ADMIN']::public.app_role[]) r;
end;
$$;

create or replace function public.close_table(p_table_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table record;
  v_open_order_count integer;
begin
  select * into v_table from public.restaurant_tables where id = p_table_id for update;
  if v_table.id is null then
    raise exception 'Table not found';
  end if;
  if not public.is_active_staff(v_table.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;

  select count(*) into v_open_order_count from public.orders
  where table_id = p_table_id and order_status not in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF');

  if v_open_order_count > 0 then
    raise exception 'Table has % unsettled order(s); cannot close', v_open_order_count;
  end if;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = p_table_id;
end;
$$;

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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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
      held_table_id = v_order.table_id
  where id = p_order_id;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = v_order.table_id;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'HOLD', 'order', p_order_id,
    jsonb_build_object('minutes', p_minutes, 'note', p_note));
end;
$$;

create or replace function public.resume_held_order(
  p_order_id uuid,
  p_table_id uuid,
  p_customer_count integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_table record;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.held_until is null then
    raise exception 'Order is not currently held';
  end if;

  select * into v_table from public.restaurant_tables
  where id = p_table_id and restaurant_id = v_order.restaurant_id
  for update;
  if v_table.id is null then
    raise exception 'Table not found';
  end if;
  if v_table.status <> 'AVAILABLE' then
    raise exception 'Table % is not available (status %)', v_table.table_number, v_table.status;
  end if;

  update public.orders
  set table_id = p_table_id,
      customer_count = coalesce(p_customer_count, customer_count),
      held_until = null,
      held_note = null,
      held_at = null,
      held_table_id = null
  where id = p_order_id;

  update public.restaurant_tables
  set status = 'OCCUPIED', current_customer_count = coalesce(p_customer_count, v_order.customer_count)
  where id = p_table_id;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'RESUME_HOLD', 'order', p_order_id,
    jsonb_build_object('table_id', p_table_id));
end;
$$;

create or replace function public.merge_tables(p_primary_order_id uuid, p_secondary_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_primary record;
  v_secondary record;
begin
  if p_primary_order_id = p_secondary_order_id then
    raise exception 'Cannot merge an order into itself';
  end if;

  select * into v_primary from public.orders where id = p_primary_order_id for update;
  select * into v_secondary from public.orders where id = p_secondary_order_id for update;
  if v_primary.id is null or v_secondary.id is null then
    raise exception 'Order not found';
  end if;
  if v_primary.restaurant_id <> v_secondary.restaurant_id then
    raise exception 'Orders belong to different restaurants';
  end if;
  if not public.is_active_staff(v_primary.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_primary.order_type <> 'DINE_IN' or v_secondary.order_type <> 'DINE_IN' then
    raise exception 'Only dine-in orders can be merged';
  end if;
  if v_primary.table_id is null or v_secondary.table_id is null or v_primary.table_id = v_secondary.table_id then
    raise exception 'Orders must be on two different tables';
  end if;
  if v_primary.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Primary order is already %', v_primary.order_status;
  end if;
  if v_secondary.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Secondary order is already %', v_secondary.order_status;
  end if;

  with offset_calc as (
    select coalesce(max(batch_number), 0) as max_bn
    from public.order_batches where order_id = p_primary_order_id
  )
  update public.order_batches ob
  set order_id = p_primary_order_id,
      batch_number = ob.batch_number + offset_calc.max_bn
  from offset_calc
  where ob.order_id = p_secondary_order_id;

  update public.order_items
  set order_id = p_primary_order_id
  where order_id = p_secondary_order_id;

  update public.orders
  set order_status = 'CANCELLED',
      cancellation_reason = 'Merged into order ' || v_primary.order_number,
      closed_at = now()
  where id = p_secondary_order_id;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = v_secondary.table_id;

  perform public.recompute_order_totals(p_primary_order_id);
  perform public.recompute_order_status(p_primary_order_id);

  perform public.write_audit_log(v_primary.restaurant_id, auth.uid(), 'MERGE', 'order', p_primary_order_id,
    jsonb_build_object('secondary_order_id', p_secondary_order_id));
end;
$$;

create or replace function public.transfer_order_table(
  p_order_id uuid,
  p_to_table_id uuid,
  p_customer_count integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_to_table record;
  v_from_table_id uuid;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Cannot transfer a % order', v_order.order_status;
  end if;
  v_from_table_id := v_order.table_id;
  if v_from_table_id is null then
    raise exception 'Only dine-in orders can be transferred between tables';
  end if;
  if p_to_table_id = v_from_table_id then
    raise exception 'Order is already on that table';
  end if;

  select * into v_to_table from public.restaurant_tables
  where id = p_to_table_id and restaurant_id = v_order.restaurant_id
  for update;
  if v_to_table.id is null then
    raise exception 'Table not found';
  end if;
  if v_to_table.status <> 'AVAILABLE' then
    raise exception 'Table % is not available (status %)', v_to_table.table_number, v_to_table.status;
  end if;

  update public.orders set table_id = p_to_table_id where id = p_order_id;

  update public.restaurant_tables
  set status = 'OCCUPIED', current_customer_count = coalesce(p_customer_count, v_order.customer_count)
  where id = p_to_table_id;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = v_from_table_id;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'TRANSFER_TABLE', 'order', p_order_id,
    jsonb_build_object('from_table_id', v_from_table_id, 'to_table_id', p_to_table_id));
end;
$$;

create or replace function public.apply_order_discount(
  p_order_id uuid,
  p_discount_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_discount record;
  v_amount numeric(12, 2) := 0;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('BILL_REQUESTED', 'COMPLETED', 'CANCELLED') then
    raise exception 'Cannot change the discount on a % order', v_order.order_status;
  end if;

  if p_discount_id is not null then
    select * into v_discount from public.discounts
    where id = p_discount_id and restaurant_id = v_order.restaurant_id and is_active;
    if v_discount.id is null then
      raise exception 'Discount not found or inactive';
    end if;
    v_amount := case
      when v_discount.type = 'PERCENTAGE' then round(v_order.subtotal * v_discount.value / 100, 2)
      else least(v_discount.value, v_order.subtotal)
    end;
  end if;

  update public.orders set discount_id = p_discount_id, discount_amount = v_amount where id = p_order_id;
  perform public.recompute_order_totals(p_order_id);
end;
$$;
