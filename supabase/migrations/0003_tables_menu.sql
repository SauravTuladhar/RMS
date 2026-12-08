-- Restaurant floor tables, menu categories, menu items, variants, and add-ons.

create table public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  table_number text not null check (char_length(trim(table_number)) > 0),
  capacity integer not null check (capacity > 0),
  location text,
  status public.table_status not null default 'AVAILABLE',
  current_customer_count integer check (current_customer_count >= 0),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, table_number)
);

create index restaurant_tables_restaurant_id_idx on public.restaurant_tables (restaurant_id);
create index restaurant_tables_status_idx on public.restaurant_tables (status);

create trigger set_updated_at
  before update on public.restaurant_tables
  for each row execute function public.set_updated_at();

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, name)
);

create index menu_categories_restaurant_id_idx on public.menu_categories (restaurant_id);

create trigger set_updated_at
  before update on public.menu_categories
  for each row execute function public.set_updated_at();

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  category_id uuid not null references public.menu_categories (id) on delete restrict,
  name text not null check (char_length(trim(name)) > 0),
  description text,
  image_url text,
  base_price numeric(10, 2) not null check (base_price >= 0),
  preparation_time_minutes integer check (preparation_time_minutes >= 0),
  is_vegetarian boolean not null default false,
  is_available boolean not null default true,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index menu_items_restaurant_id_idx on public.menu_items (restaurant_id);
create index menu_items_category_id_idx on public.menu_items (category_id);
create index menu_items_is_available_idx on public.menu_items (is_available);

create trigger set_updated_at
  before update on public.menu_items
  for each row execute function public.set_updated_at();

-- e.g. Chicken Momo: Regular / Fried / Jhol at different prices.
create table public.menu_item_variants (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  price numeric(10, 2) not null check (price >= 0),
  is_default boolean not null default false,
  is_available boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (menu_item_id, name)
);

create index menu_item_variants_menu_item_id_idx on public.menu_item_variants (menu_item_id);

create trigger set_updated_at
  before update on public.menu_item_variants
  for each row execute function public.set_updated_at();

-- e.g. Extra cheese +NPR 50, Extra sauce +NPR 30.
create table public.menu_item_addons (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  price numeric(10, 2) not null check (price >= 0),
  is_available boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (menu_item_id, name)
);

create index menu_item_addons_menu_item_id_idx on public.menu_item_addons (menu_item_id);

create trigger set_updated_at
  before update on public.menu_item_addons
  for each row execute function public.set_updated_at();
