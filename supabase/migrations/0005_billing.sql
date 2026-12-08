-- Discounts, invoices (price snapshots), invoice items, payments (partial/split), refunds.

create table public.discounts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  type public.discount_type not null,
  value numeric(10, 2) not null check (value >= 0),
  requires_authorization boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, name),
  check (type <> 'PERCENTAGE' or value <= 100)
);

create index discounts_restaurant_id_idx on public.discounts (restaurant_id);

create trigger set_updated_at
  before update on public.discounts
  for each row execute function public.set_updated_at();

alter table public.orders
  add column discount_id uuid references public.discounts (id) on delete set null;

-- One invoice per order. All monetary fields and invoice_items are a frozen snapshot
-- taken at generation time, so later menu price edits never change a historical invoice.
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  order_id uuid not null unique references public.orders (id) on delete restrict,
  invoice_number text not null,
  table_number_snapshot text,
  waiter_name_snapshot text,
  customer_name_snapshot text,
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  service_charge_amount numeric(12, 2) not null default 0 check (service_charge_amount >= 0),
  tax_amount numeric(12, 2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  tax_percent_snapshot numeric(5, 2) not null default 0,
  service_charge_percent_snapshot numeric(5, 2) not null default 0,
  payment_status public.payment_status not null default 'UNPAID',
  issued_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, invoice_number)
);

create index invoices_restaurant_id_idx on public.invoices (restaurant_id);
create index invoices_payment_status_idx on public.invoices (payment_status);

create trigger set_updated_at
  before update on public.invoices
  for each row execute function public.set_updated_at();

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  order_item_id uuid references public.order_items (id) on delete set null,
  item_name text not null,
  variant_name text,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  addons jsonb not null default '[]'::jsonb,
  line_total numeric(12, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create index invoice_items_restaurant_id_idx on public.invoice_items (restaurant_id);
create index invoice_items_invoice_id_idx on public.invoice_items (invoice_id);

create or replace function public.invoice_items_fill_restaurant_id()
returns trigger
language plpgsql
as $$
begin
  select i.restaurant_id into new.restaurant_id
  from public.invoices i
  where i.id = new.invoice_id;
  return new;
end;
$$;

create trigger fill_restaurant_id
  before insert on public.invoice_items
  for each row execute function public.invoice_items_fill_restaurant_id();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  method public.payment_method not null,
  reference_number text,
  notes text,
  received_by uuid references public.profiles (id) on delete set null,
  create_idempotency_key uuid,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_restaurant_id_idx on public.payments (restaurant_id);
create index payments_invoice_id_idx on public.payments (invoice_id);
create unique index payments_create_idempotency_key_key
  on public.payments (invoice_id, create_idempotency_key)
  where create_idempotency_key is not null;

create trigger set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

create table public.payment_refunds (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  payment_id uuid not null references public.payments (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  reason text not null check (char_length(trim(reason)) > 0),
  refunded_by uuid references public.profiles (id) on delete set null,
  refunded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index payment_refunds_restaurant_id_idx on public.payment_refunds (restaurant_id);
create index payment_refunds_payment_id_idx on public.payment_refunds (payment_id);

create or replace function public.payment_refunds_fill_restaurant_id()
returns trigger
language plpgsql
as $$
begin
  select p.restaurant_id into new.restaurant_id
  from public.payments p
  where p.id = new.payment_id;
  return new;
end;
$$;

create trigger fill_restaurant_id
  before insert on public.payment_refunds
  for each row execute function public.payment_refunds_fill_restaurant_id();
