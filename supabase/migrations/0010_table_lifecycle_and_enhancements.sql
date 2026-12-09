-- Table-lifecycle enhancements: hold-and-return, merge, and force-close-with-reason,
-- plus a few other gaps closed alongside them (atomic purchase recording, a fixed
-- transfer-table RPC, and a public bucket for menu item photos).
--
-- A new terminal order_status value, WRITTEN_OFF, is added rather than reusing
-- COMPLETED: in this schema COMPLETED is set exclusively by record_payment() once an
-- invoice is paid in full (0009_rpc_functions.sql), and getSalesReport() sums
-- total_amount for COMPLETED orders as revenue. Reusing COMPLETED for a force-closed,
-- still-unpaid order would silently inflate reported revenue. WRITTEN_OFF is excluded
-- from that sum (only COMPLETED is summed) while still being a terminal state that
-- frees the table and stops further item/batch edits -- every place that currently
-- branches on "is this order already finished" (COMPLETED, CANCELLED) is updated below
-- to also treat WRITTEN_OFF that way.

alter type public.order_status add value if not exists 'WRITTEN_OFF';

-- ---------------------------------------------------------------------------
-- Hold (customer steps out, returns later) / force-close (manager write-off) state.
-- Deliberately on `orders`, not a new table or order_status value for "held" --
-- decision: holding releases the table immediately and is tracked as plain columns
-- so the order's eventual real payment can still be recorded normally.
-- ---------------------------------------------------------------------------

alter table public.orders
  add column held_until timestamptz,
  add column held_note text,
  add column held_at timestamptz,
  add column held_table_id uuid references public.restaurant_tables (id) on delete set null,
  add column write_off_reason text,
  add column write_off_at timestamptz,
  add column write_off_by uuid references public.profiles (id) on delete set null;

create index orders_held_until_idx on public.orders (held_until) where held_until is not null;

-- ---------------------------------------------------------------------------
-- Patch existing "is this order finished" guards to also treat WRITTEN_OFF as
-- terminal, matching COMPLETED/CANCELLED. Bodies are otherwise unchanged from
-- 0009_rpc_functions.sql.
-- ---------------------------------------------------------------------------

create or replace function public.recompute_order_status(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current public.order_status;
  v_total_active integer;
  v_served integer;
  v_ready_or_served integer;
  v_untouched integer;
begin
  select order_status into v_current from public.orders where id = p_order_id;
  if v_current in ('BILL_REQUESTED', 'COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    return;
  end if;

  select count(*) filter (where status <> 'CANCELLED'),
         count(*) filter (where status = 'SERVED'),
         count(*) filter (where status in ('READY', 'SERVED')),
         count(*) filter (where status = 'NEW')
  into v_total_active, v_served, v_ready_or_served, v_untouched
  from public.order_items
  where order_id = p_order_id;

  if v_total_active = 0 then
    return;
  elsif v_served = v_total_active then
    update public.orders set order_status = 'SERVED' where id = p_order_id;
  elsif v_ready_or_served = v_total_active then
    update public.orders set order_status = 'READY' where id = p_order_id;
  elsif v_untouched = v_total_active then
    update public.orders set order_status = 'OPEN' where id = p_order_id;
  else
    update public.orders set order_status = 'IN_PROGRESS' where id = p_order_id;
  end if;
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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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
  if not public.is_active_staff(v_item.restaurant_id, array['CHEF', 'WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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
  elsif v_role = 'WAITER' then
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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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
  if not public.is_active_staff(v_table.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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

-- ---------------------------------------------------------------------------
-- hold_order_and_release_table: customer steps out before paying. Table goes straight
-- back to AVAILABLE (decision: don't block it on the held bill); the order itself is
-- untouched status-wise so it still shows up in the normal billing queue once resumed.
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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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

grant execute on function public.hold_order_and_release_table(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- resume_held_order: the customer is back. Any AVAILABLE table may be used, not just
-- the one they were held from (decision: hold doesn't reserve a table).
-- ---------------------------------------------------------------------------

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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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

grant execute on function public.resume_held_order(uuid, uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- force_close_order: manager write-off. OWNER/ADMIN only, reason required. Leaves any
-- invoice/payment rows exactly as they are (UNPAID/PARTIALLY_PAID stays visible as a
-- flagged item in billing) and uses WRITTEN_OFF rather than COMPLETED so revenue
-- reports (which sum COMPLETED orders) are not affected.
-- ---------------------------------------------------------------------------

create or replace function public.force_close_order(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
begin
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason is required to force-close an order';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Order is already %', v_order.order_status;
  end if;

  update public.orders
  set order_status = 'WRITTEN_OFF',
      write_off_reason = p_reason,
      write_off_at = now(),
      write_off_by = auth.uid(),
      closed_at = now()
  where id = p_order_id;

  if v_order.table_id is not null then
    update public.restaurant_tables
    set status = 'AVAILABLE', current_customer_count = null
    where id = v_order.table_id;
  end if;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'FORCE_CLOSE', 'order', p_order_id,
    jsonb_build_object('reason', p_reason));
end;
$$;

grant execute on function public.force_close_order(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- merge_tables: consolidate the secondary table's order into the primary table's
-- order (decision: merge = combine into one order, not a persistent "table group").
-- Re-parents batches (offsetting batch_number to dodge the unique(order_id,
-- batch_number) constraint) and items, cancels the now-empty secondary order, frees
-- its table, and recomputes the primary order's totals.
-- ---------------------------------------------------------------------------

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
  if not public.is_active_staff(v_primary.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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

grant execute on function public.merge_tables(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- transfer_order_table: replaces the three unguarded client-side .update() calls in
-- transferOrderTable() (src/services/tables.ts), which silently no-op under RLS for a
-- WAITER caller since restaurant_tables/orders UPDATE policies are OWNER/ADMIN-only.
-- ---------------------------------------------------------------------------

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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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

grant execute on function public.transfer_order_table(uuid, uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- record_purchase: atomic replacement for the three sequential client writes in
-- recordPurchase() (src/services/inventory.ts) -- insert purchase, log the inventory
-- transaction, and bump current_stock all in one transaction.
-- ---------------------------------------------------------------------------

create or replace function public.record_purchase(
  p_ingredient_id uuid,
  p_supplier_id uuid,
  p_quantity numeric,
  p_unit_cost numeric,
  p_purchase_date date,
  p_invoice_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant_id uuid;
  v_ingredient record;
  v_purchase_id uuid;
  v_total_cost numeric(12, 2);
begin
  v_restaurant_id := public.current_restaurant_id();
  if not public.is_active_staff(v_restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to record purchases';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be positive';
  end if;
  if p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Unit cost must not be negative';
  end if;

  select * into v_ingredient from public.inventory_ingredients
  where id = p_ingredient_id and restaurant_id = v_restaurant_id
  for update;
  if v_ingredient.id is null then
    raise exception 'Ingredient not found';
  end if;

  v_total_cost := round(p_quantity * p_unit_cost, 2);

  insert into public.purchases (
    restaurant_id, ingredient_id, supplier_id, quantity, unit_cost, total_cost,
    purchase_date, invoice_reference, recorded_by
  ) values (
    v_restaurant_id, p_ingredient_id, p_supplier_id, p_quantity, p_unit_cost, v_total_cost,
    p_purchase_date, p_invoice_reference, auth.uid()
  )
  returning id into v_purchase_id;

  insert into public.inventory_transactions (restaurant_id, ingredient_id, type, quantity_change, notes, created_by)
  values (v_restaurant_id, p_ingredient_id, 'PURCHASE', p_quantity, 'Purchase recorded', auth.uid());

  update public.inventory_ingredients
  set current_stock = current_stock + p_quantity
  where id = p_ingredient_id;

  perform public.write_audit_log(v_restaurant_id, auth.uid(), 'CREATE', 'purchase', v_purchase_id,
    jsonb_build_object('ingredient_id', p_ingredient_id, 'quantity', p_quantity));

  return v_purchase_id;
end;
$$;

grant execute on function public.record_purchase(uuid, uuid, numeric, numeric, date, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage bucket for menu item photos. Public read (menu photos are shown to anyone
-- browsing the menu); writes restricted to OWNER/ADMIN of the restaurant named by the
-- first path segment (convention: {restaurant_id}/{menu_item_id}/{filename}).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do nothing;

create policy "menu_images_public_read" on storage.objects
  for select using (bucket_id = 'menu-images');

create policy "menu_images_staff_insert" on storage.objects
  for insert with check (
    bucket_id = 'menu-images'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['OWNER', 'ADMIN']::public.app_role[])
  );

create policy "menu_images_staff_update" on storage.objects
  for update using (
    bucket_id = 'menu-images'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['OWNER', 'ADMIN']::public.app_role[])
  );

create policy "menu_images_staff_delete" on storage.objects
  for delete using (
    bucket_id = 'menu-images'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['OWNER', 'ADMIN']::public.app_role[])
  );
