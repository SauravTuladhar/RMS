-- Core tenancy: restaurants, user profiles (role + membership), per-restaurant settings.

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  legal_name text,
  address text,
  phone text,
  email text,
  logo_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_updated_at
  before update on public.restaurants
  for each row execute function public.set_updated_at();

-- One row per authenticated user. The row is the single source of truth for role and
-- restaurant membership -- RLS policies read this table, never a client-supplied claim.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  restaurant_id uuid references public.restaurants (id) on delete restrict,
  full_name text not null check (char_length(trim(full_name)) > 0),
  email text not null,
  phone text,
  role public.app_role not null,
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_email_key on public.profiles (email);
create index profiles_restaurant_id_idx on public.profiles (restaurant_id);
create index profiles_role_idx on public.profiles (role);

create trigger set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Configurable tax / service charge -- never hardcoded in application code.
create table public.restaurant_settings (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique references public.restaurants (id) on delete cascade,
  currency_code text not null default 'NPR',
  tax_percent numeric(5, 2) not null default 0 check (tax_percent >= 0 and tax_percent <= 100),
  service_charge_percent numeric(5, 2) not null default 0
    check (service_charge_percent >= 0 and service_charge_percent <= 100),
  invoice_prefix text not null default 'INV',
  next_invoice_sequence bigint not null default 1 check (next_invoice_sequence > 0),
  low_stock_notifications_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_updated_at
  before update on public.restaurant_settings
  for each row execute function public.set_updated_at();
