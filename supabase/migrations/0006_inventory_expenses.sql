-- Optional inventory module (ingredients, recipes, suppliers, purchases, stock
-- transactions) and expense tracking.

create type public.inventory_transaction_type as enum (
  'PURCHASE', 'CONSUMPTION', 'ADJUSTMENT', 'WASTE'
);

create type public.expense_category as enum (
  'RENT', 'ELECTRICITY', 'WATER', 'SALARY', 'RAW_MATERIALS', 'MAINTENANCE', 'MARKETING', 'OTHER'
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  contact_person text,
  phone text,
  email text,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index suppliers_restaurant_id_idx on public.suppliers (restaurant_id);

create trigger set_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();

create table public.inventory_ingredients (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  unit text not null check (char_length(trim(unit)) > 0),
  current_stock numeric(12, 3) not null default 0 check (current_stock >= 0),
  low_stock_threshold numeric(12, 3) check (low_stock_threshold >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, name)
);

create index inventory_ingredients_restaurant_id_idx on public.inventory_ingredients (restaurant_id);

create trigger set_updated_at
  before update on public.inventory_ingredients
  for each row execute function public.set_updated_at();

-- Links a menu item to the ingredients (and quantities) it consumes per unit sold.
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  ingredient_id uuid not null references public.inventory_ingredients (id) on delete restrict,
  quantity_required numeric(12, 3) not null check (quantity_required > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (menu_item_id, ingredient_id)
);

create index recipes_menu_item_id_idx on public.recipes (menu_item_id);
create index recipes_ingredient_id_idx on public.recipes (ingredient_id);

create trigger set_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  supplier_id uuid references public.suppliers (id) on delete set null,
  ingredient_id uuid not null references public.inventory_ingredients (id) on delete restrict,
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_cost numeric(12, 2) not null check (unit_cost >= 0),
  total_cost numeric(12, 2) not null check (total_cost >= 0),
  purchase_date date not null default current_date,
  invoice_reference text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index purchases_restaurant_id_idx on public.purchases (restaurant_id);
create index purchases_ingredient_id_idx on public.purchases (ingredient_id);

create trigger set_updated_at
  before update on public.purchases
  for each row execute function public.set_updated_at();

-- Append-only ledger of every stock change. current_stock on inventory_ingredients is
-- only ever mutated by the RPCs that also insert here, so stock history stays auditable.
create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  ingredient_id uuid not null references public.inventory_ingredients (id) on delete restrict,
  type public.inventory_transaction_type not null,
  quantity_change numeric(12, 3) not null check (quantity_change <> 0),
  reference_order_id uuid references public.orders (id) on delete set null,
  reference_order_item_id uuid references public.order_items (id) on delete set null,
  reference_purchase_id uuid references public.purchases (id) on delete set null,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index inventory_transactions_restaurant_id_idx on public.inventory_transactions (restaurant_id);
create index inventory_transactions_ingredient_id_idx on public.inventory_transactions (ingredient_id);

-- Prevents double-deducting the same order item's recipe consumption if an order's
-- status is updated more than once (e.g. READY -> SERVED -> COMPLETED retried).
create unique index inventory_transactions_consumption_once_key
  on public.inventory_transactions (reference_order_item_id, ingredient_id)
  where type = 'CONSUMPTION' and reference_order_item_id is not null;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  category public.expense_category not null,
  amount numeric(12, 2) not null check (amount > 0),
  payment_method public.payment_method not null,
  expense_date date not null default current_date,
  description text,
  receipt_url text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index expenses_restaurant_id_idx on public.expenses (restaurant_id);
create index expenses_expense_date_idx on public.expenses (expense_date);

create trigger set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();
