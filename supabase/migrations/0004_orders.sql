-- Orders, order batches (kitchen tickets), order items (with item-level status),
-- and append-only history tables for both order- and item-level status changes.
--
-- Child tables carry a denormalized restaurant_id, auto-populated from their parent by
-- trigger (never supplied by the client) so RLS policies in 0008 can filter on it
-- directly instead of joining up through orders every time.

alter table public.restaurant_settings
  add column next_order_sequence bigint not null default 1 check (next_order_sequence > 0);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  order_number text not null,
  table_id uuid references public.restaurant_tables (id) on delete restrict,
  waiter_id uuid references public.profiles (id) on delete set null,
  customer_name text,
  customer_count integer check (customer_count >= 0),
  order_type public.order_type not null default 'DINE_IN',
  order_status public.order_status not null default 'OPEN',
  subtotal numeric(12, 2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  service_charge numeric(12, 2) not null default 0 check (service_charge >= 0),
  tax_amount numeric(12, 2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(12, 2) not null default 0 check (total_amount >= 0),
  notes text,
  cancellation_reason text,
  create_idempotency_key uuid,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, order_number),
  check (order_type = 'DINE_IN' or table_id is null)
);

create index orders_restaurant_id_idx on public.orders (restaurant_id);
create index orders_table_id_idx on public.orders (table_id);
create index orders_waiter_id_idx on public.orders (waiter_id);
create index orders_order_status_idx on public.orders (order_status);
create index orders_created_at_idx on public.orders (created_at);

-- Lets the client safely retry a submission (e.g. after a dropped connection)
-- without creating a duplicate order; enforced in create_order_with_items().
create unique index orders_create_idempotency_key_key
  on public.orders (restaurant_id, create_idempotency_key)
  where create_idempotency_key is not null;

create trigger set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- A batch is one "kitchen ticket": the set of items submitted together. Adding more
-- items later to an open order creates a NEW batch instead of resending prior items.
create table public.order_batches (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  batch_number integer not null check (batch_number > 0),
  created_by uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz not null default now(),
  create_idempotency_key uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, batch_number)
);

create index order_batches_restaurant_id_idx on public.order_batches (restaurant_id);
create index order_batches_order_id_idx on public.order_batches (order_id);
create unique index order_batches_create_idempotency_key_key
  on public.order_batches (order_id, create_idempotency_key)
  where create_idempotency_key is not null;

create or replace function public.order_batches_fill_restaurant_id()
returns trigger
language plpgsql
as $$
begin
  select o.restaurant_id into new.restaurant_id
  from public.orders o
  where o.id = new.order_id;
  return new;
end;
$$;

create trigger fill_restaurant_id
  before insert on public.order_batches
  for each row execute function public.order_batches_fill_restaurant_id();

create trigger set_updated_at
  before update on public.order_batches
  for each row execute function public.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  order_batch_id uuid not null references public.order_batches (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete set null,
  variant_id uuid references public.menu_item_variants (id) on delete set null,
  item_name text not null,
  variant_name text,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  addons jsonb not null default '[]'::jsonb,
  special_instructions text,
  status public.order_item_status not null default 'NEW',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index order_items_restaurant_id_idx on public.order_items (restaurant_id);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_order_batch_id_idx on public.order_items (order_batch_id);
create index order_items_status_idx on public.order_items (status);

create or replace function public.order_items_fill_restaurant_id()
returns trigger
language plpgsql
as $$
begin
  select o.restaurant_id into new.restaurant_id
  from public.orders o
  where o.id = new.order_id;
  return new;
end;
$$;

create trigger fill_restaurant_id
  before insert on public.order_items
  for each row execute function public.order_items_fill_restaurant_id();

create trigger set_updated_at
  before update on public.order_items
  for each row execute function public.set_updated_at();

create table public.order_item_status_history (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  previous_status public.order_item_status,
  new_status public.order_item_status not null,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);

create index order_item_status_history_restaurant_id_idx
  on public.order_item_status_history (restaurant_id);
create index order_item_status_history_order_item_id_idx
  on public.order_item_status_history (order_item_id);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  previous_status public.order_status,
  new_status public.order_status not null,
  changed_by uuid references public.profiles (id) on delete set null,
  reason text,
  changed_at timestamptz not null default now()
);

create index order_status_history_restaurant_id_idx on public.order_status_history (restaurant_id);
create index order_status_history_order_id_idx on public.order_status_history (order_id);

-- Automatically append to the two history tables whenever a status column actually
-- changes, instead of trusting the client to remember to log it. SECURITY DEFINER so
-- the insert succeeds regardless of the caller's own grants on the history tables.
create or replace function public.log_order_item_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.order_item_status_history
      (restaurant_id, order_item_id, previous_status, new_status, changed_by)
    values (new.restaurant_id, new.id, old.status, new.status, auth.uid());
  end if;
  return new;
end;
$$;

create trigger log_status_change
  after update on public.order_items
  for each row execute function public.log_order_item_status_change();

create or replace function public.log_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.order_status is distinct from old.order_status then
    insert into public.order_status_history
      (restaurant_id, order_id, previous_status, new_status, changed_by, reason)
    values (new.restaurant_id, new.id, old.order_status, new.order_status, auth.uid(), new.cancellation_reason);
  end if;
  return new;
end;
$$;

create trigger log_status_change
  after update on public.orders
  for each row execute function public.log_order_status_change();
