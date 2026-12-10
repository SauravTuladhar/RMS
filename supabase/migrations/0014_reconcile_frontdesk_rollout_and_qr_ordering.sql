-- Reconciliation migration.
--
-- supabase_migrations.schema_migrations on production shows 0011, 0012 and 0013 as
-- applied, but direct inspection of the live database (pg_get_functiondef / information_
-- schema, run interactively against the linked project) showed most of their intended
-- effect never actually took hold:
--   * 0011 only got as far as its first statement (`alter type ... add value
--     'FRONTDESK'`) before erroring on SQLSTATE 55P04 (see the now-trimmed
--     0011_frontdesk_role.sql) -- the discounts policy and every RPC role-array
--     widening in that file never ran.
--   * 0012's create_order_with_items (RESERVED-table support) was found reverted to
--     its pre-0012 body.
--   * 0013's customer-ordering objects (customer_order_requests table, its enum,
--     the anon menu-read policies, resolve_table_by_qr, submit_customer_order_request,
--     get_customer_order_request_status, approve/reject_customer_order_request) do not
--     exist at all. qr_token exists but without its not-null/default/unique
--     constraints, and every existing row has qr_token = null. close_table and
--     regenerate_table_qr_token exist but as hand-written, out-of-band replacements
--     (inline role checks instead of is_active_staff, and in regenerate's case a
--     broken token format/return shape that doesn't match the '/order/:tableId/:qrToken'
--     route the frontend actually uses) -- someone patched production directly through
--     the SQL editor rather than through a migration, after 0013 had already partially
--     landed.
--
-- Every statement below is idempotent (create or replace / drop-then-create / IF NOT
-- EXISTS / IF EXISTS guards) so this is safe to run both on this already-drifted
-- production database and on a brand new environment where 0011-0013 applied cleanly
-- the first time.

-- ---------------------------------------------------------------------------
-- FRONTDESK role-array widening (the rest of 0011), using the FRONTDESK value that
-- (whether from 0011's first statement or from this migration's own prior run) is
-- already committed in an earlier transaction, so it's safe to use here.
-- ---------------------------------------------------------------------------

drop policy if exists discounts_select on public.discounts;
create policy discounts_select on public.discounts for select
  using (public.is_active_staff(restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

-- create_order_with_items: FRONTDESK (0011) + RESERVED-table seating (0012), merged.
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

-- close_table: FRONTDESK (0011) + clears a stale reservation on close (an enhancement
-- found live on production with no matching migration -- preserved and folded in here
-- so it's captured in git and reproducible on every environment going forward).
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
  set status = 'AVAILABLE', current_customer_count = null, reserved_until = null, updated_at = now()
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

-- ---------------------------------------------------------------------------
-- qr_token reconciliation: restore the not-null/default/unique shape 0013 intended,
-- and backfill every row currently stuck at null (every table on production, as of
-- this migration).
-- ---------------------------------------------------------------------------

update public.restaurant_tables
set qr_token = encode(extensions.gen_random_bytes(16), 'hex')
where qr_token is null;

alter table public.restaurant_tables alter column qr_token set default encode(extensions.gen_random_bytes(16), 'hex');
alter table public.restaurant_tables alter column qr_token set not null;

drop index if exists public.idx_restaurant_tables_qr_token;
alter table public.restaurant_tables drop constraint if exists restaurant_tables_qr_token_key;
alter table public.restaurant_tables add constraint restaurant_tables_qr_token_key unique (qr_token);

-- ---------------------------------------------------------------------------
-- Customer QR self-ordering objects (the rest of 0013). The 'CUSTOMER_ORDER_REQUEST'
-- value added below is only ever used inside function bodies further down, never in a
-- direct top-level statement in this same transaction, so it doesn't hit the 55P04
-- same-transaction restriction.
-- ---------------------------------------------------------------------------

alter type public.notification_type add value if not exists 'CUSTOMER_ORDER_REQUEST';

do $$
begin
  if not exists (select 1 from pg_type where typname = 'customer_order_request_status') then
    create type public.customer_order_request_status as enum ('PENDING', 'APPROVED', 'REJECTED');
  end if;
end $$;

create table if not exists public.customer_order_requests (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  table_id uuid not null references public.restaurant_tables (id) on delete cascade,
  customer_name text,
  customer_count integer check (customer_count is null or customer_count > 0),
  items jsonb not null,
  status public.customer_order_request_status not null default 'PENDING',
  rejection_reason text,
  order_id uuid references public.orders (id) on delete set null,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  request_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now()
);

create index if not exists customer_order_requests_restaurant_id_idx on public.customer_order_requests (restaurant_id);
create index if not exists customer_order_requests_table_id_idx on public.customer_order_requests (table_id);
create index if not exists customer_order_requests_status_idx on public.customer_order_requests (status);

alter table public.customer_order_requests enable row level security;

drop policy if exists customer_order_requests_select on public.customer_order_requests;
create policy customer_order_requests_select on public.customer_order_requests
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists menu_categories_public_select on public.menu_categories;
create policy menu_categories_public_select on public.menu_categories
  for select to anon
  using (is_active);

drop policy if exists menu_items_public_select on public.menu_items;
create policy menu_items_public_select on public.menu_items
  for select to anon
  using (is_available and not is_archived);

drop policy if exists menu_item_variants_public_select on public.menu_item_variants;
create policy menu_item_variants_public_select on public.menu_item_variants
  for select to anon
  using (
    is_available
    and exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_variants.menu_item_id and mi.is_available and not mi.is_archived
    )
  );

drop policy if exists menu_item_addons_public_select on public.menu_item_addons;
create policy menu_item_addons_public_select on public.menu_item_addons
  for select to anon
  using (
    is_available
    and exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_addons.menu_item_id and mi.is_available and not mi.is_archived
    )
  );

create or replace function public.resolve_table_by_qr(p_table_id uuid, p_qr_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table record;
  v_restaurant record;
begin
  select * into v_table from public.restaurant_tables where id = p_table_id;
  if v_table.id is null or v_table.is_archived or v_table.qr_token is distinct from p_qr_token then
    raise exception 'Invalid table or QR code';
  end if;

  select * into v_restaurant from public.restaurants where id = v_table.restaurant_id;
  if v_restaurant.id is null or not v_restaurant.is_active then
    raise exception 'This restaurant is not currently accepting orders';
  end if;

  return jsonb_build_object(
    'restaurant_id', v_restaurant.id,
    'restaurant_name', v_restaurant.name,
    'table_id', v_table.id,
    'table_number', v_table.table_number,
    'capacity', v_table.capacity,
    'status', v_table.status
  );
end;
$$;

grant execute on function public.resolve_table_by_qr(uuid, text) to anon;

create or replace function public.submit_customer_order_request(
  p_table_id uuid,
  p_qr_token text,
  p_customer_name text,
  p_customer_count integer,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table record;
  v_request_id uuid;
  v_request_token text;
begin
  select * into v_table from public.restaurant_tables where id = p_table_id;
  if v_table.id is null or v_table.is_archived or v_table.qr_token is distinct from p_qr_token then
    raise exception 'Invalid table or QR code';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'An order must contain at least one item';
  end if;

  insert into public.customer_order_requests (
    restaurant_id, table_id, customer_name, customer_count, items
  ) values (
    v_table.restaurant_id, p_table_id, p_customer_name, p_customer_count, p_items
  )
  returning id, request_token into v_request_id, v_request_token;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_table_id)
  select v_table.restaurant_id, r, 'CUSTOMER_ORDER_REQUEST', 'New self-order request',
         'Table ' || v_table.table_number || ' wants to order', p_table_id
  from unnest(array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) r;

  return jsonb_build_object('request_id', v_request_id, 'request_token', v_request_token);
end;
$$;

grant execute on function public.submit_customer_order_request(uuid, text, text, integer, jsonb) to anon;

create or replace function public.get_customer_order_request_status(p_request_id uuid, p_request_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
  v_order_status public.order_status;
begin
  select * into v_request from public.customer_order_requests
  where id = p_request_id and request_token = p_request_token;
  if v_request.id is null then
    raise exception 'Request not found';
  end if;

  if v_request.order_id is not null then
    select order_status into v_order_status from public.orders where id = v_request.order_id;
  end if;

  return jsonb_build_object(
    'status', v_request.status,
    'rejection_reason', v_request.rejection_reason,
    'order_id', v_request.order_id,
    'order_status', v_order_status
  );
end;
$$;

grant execute on function public.get_customer_order_request_status(uuid, text) to anon;

create or replace function public.approve_customer_order_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
  v_existing_order_id uuid;
  v_order_id uuid;
begin
  select * into v_request from public.customer_order_requests where id = p_request_id for update;
  if v_request.id is null then
    raise exception 'Request not found';
  end if;
  if not public.is_active_staff(v_request.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_request.status <> 'PENDING' then
    raise exception 'Request is already %', v_request.status;
  end if;

  select id into v_existing_order_id from public.orders
  where table_id = v_request.table_id
    and order_status in ('OPEN', 'IN_PROGRESS', 'READY', 'SERVED', 'BILL_REQUESTED')
  order by created_at desc
  limit 1;

  if v_existing_order_id is not null then
    perform public.add_order_batch(v_existing_order_id, v_request.items);
    v_order_id := v_existing_order_id;
  else
    v_order_id := public.create_order_with_items(
      v_request.table_id, v_request.customer_name, v_request.customer_count, 'DINE_IN'::public.order_type, v_request.items
    );
  end if;

  update public.customer_order_requests
  set status = 'APPROVED', order_id = v_order_id, reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request_id;

  return v_order_id;
end;
$$;

grant execute on function public.approve_customer_order_request(uuid) to authenticated;

create or replace function public.reject_customer_order_request(p_request_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
begin
  select * into v_request from public.customer_order_requests where id = p_request_id for update;
  if v_request.id is null then
    raise exception 'Request not found';
  end if;
  if not public.is_active_staff(v_request.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_request.status <> 'PENDING' then
    raise exception 'Request is already %', v_request.status;
  end if;

  update public.customer_order_requests
  set status = 'REJECTED', rejection_reason = p_reason, reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request_id;
end;
$$;

grant execute on function public.reject_customer_order_request(uuid, text) to authenticated;

-- regenerate_table_qr_token: restore the clean contract (OWNER/ADMIN only, returns the
-- plain hex token as text, matching services/tables.ts and the '/order/:tableId/:qrToken'
-- route). The out-of-band replacement found live on production returned a jsonb
-- envelope and generated a 'table_<id>_<hex>' token plus a '/customer/order/<token>'
-- link that doesn't match any route the app defines -- drop it first since its return
-- type (jsonb) differs from the original (text) and CREATE OR REPLACE can't change that.
drop function if exists public.regenerate_table_qr_token(uuid);

create function public.regenerate_table_qr_token(p_table_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table record;
  v_new_token text;
begin
  select * into v_table from public.restaurant_tables where id = p_table_id for update;
  if v_table.id is null then
    raise exception 'Table not found';
  end if;
  if not public.is_active_staff(v_table.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;

  v_new_token := encode(extensions.gen_random_bytes(16), 'hex');
  update public.restaurant_tables set qr_token = v_new_token where id = p_table_id;
  return v_new_token;
end;
$$;

grant execute on function public.regenerate_table_qr_token(uuid) to authenticated;
