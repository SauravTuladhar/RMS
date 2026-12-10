-- QR self-ordering: each table gets a unique "credential" (qr_token) a customer can
-- scan to browse the menu and submit an order from their own phone, with no login.
-- The submission lands as a PENDING customer_order_requests row; staff review and
-- approve/reject it from the Tables page. Approval doesn't reimplement order creation
-- -- it calls the existing create_order_with_items / add_order_batch RPCs directly, so
-- an approved request becomes a normal order and flows through the exact same kitchen
-- pipeline as a staff-entered one.
--
-- Every anonymous interaction goes through a SECURITY DEFINER RPC below (never direct
-- table RLS) except for reading the menu itself, which gets one additive, narrowly-
-- scoped anon SELECT policy per menu table -- menu content isn't sensitive, and this
-- lets the public ordering page reuse listCategories/listMenuItemsWithOptions
-- (src/services/menu.ts) unchanged instead of a parallel read path.

alter table public.restaurant_tables
  add column qr_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex');

alter type public.notification_type add value if not exists 'CUSTOMER_ORDER_REQUEST';

create type public.customer_order_request_status as enum ('PENDING', 'APPROVED', 'REJECTED');

create table public.customer_order_requests (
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

create index customer_order_requests_restaurant_id_idx on public.customer_order_requests (restaurant_id);
create index customer_order_requests_table_id_idx on public.customer_order_requests (table_id);
create index customer_order_requests_status_idx on public.customer_order_requests (status);

alter table public.customer_order_requests enable row level security;

-- Staff read pending/past requests directly (same as every other staff list in this
-- app). No insert/update/delete policy exists for any role -- every write goes through
-- a SECURITY DEFINER RPC below, same rule as audit_logs (0007_notifications_audit.sql).
create policy customer_order_requests_select on public.customer_order_requests
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- Public, token-less menu browsing. Additive to (never replaces) the staff-only
-- `_select` policies in 0008_rls_policies.sql -- permissive policies OR together.
-- ---------------------------------------------------------------------------

create policy menu_categories_public_select on public.menu_categories
  for select to anon
  using (is_active);

create policy menu_items_public_select on public.menu_items
  for select to anon
  using (is_available and not is_archived);

create policy menu_item_variants_public_select on public.menu_item_variants
  for select to anon
  using (
    is_available
    and exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_variants.menu_item_id and mi.is_available and not mi.is_archived
    )
  );

create policy menu_item_addons_public_select on public.menu_item_addons
  for select to anon
  using (
    is_available
    and exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_addons.menu_item_id and mi.is_available and not mi.is_archived
    )
  );

-- ---------------------------------------------------------------------------
-- resolve_table_by_qr: first call the public ordering page makes. Validates the
-- table/token pair ("table credentials") and returns just enough to render a header
-- and start browsing.
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- submit_customer_order_request: stores the raw items jsonb -- same shape
-- insert_priced_order_items already expects (0009_rpc_functions.sql:63-139) -- without
-- pricing or validating it. All real validation (menu item availability, pricing)
-- happens once, at approval time, by handing it straight to create_order_with_items /
-- add_order_batch. Returns a request_token the customer's browser holds to poll its
-- own request's status; nobody else can derive it.
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- get_customer_order_request_status: what the live status page polls. Token-gated --
-- the id alone isn't enough, so one customer can't watch another's request.
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- approve_customer_order_request: staff-only. Reuses create_order_with_items /
-- add_order_batch verbatim rather than reimplementing order creation -- auth.uid()
-- still resolves to the approving staff member inside those nested calls, so the
-- resulting order is attributed to whoever clicked Approve, same as if they'd entered
-- it by hand.
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- regenerate_table_qr_token: OWNER/ADMIN only. A plain client update can't call
-- gen_random_bytes itself, so this is a thin RPC rather than a direct column write.
-- ---------------------------------------------------------------------------

create or replace function public.regenerate_table_qr_token(p_table_id uuid)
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
