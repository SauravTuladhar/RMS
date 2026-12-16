-- ---------------------------------------------------------------------------
-- Customer loyalty / repeat-visit tracking, part 1: the customers table + RLS
-- + helper RPCs. Purely additive -- no existing function body or signature
-- changes here (those are in 0034_customer_visit_linking.sql).
--
-- There is currently no customer identity concept in the app: orders only has
-- a free-text customer_name (no phone/email), and room_bookings has a
-- required guest_phone but it's per-booking, not a reusable profile. This
-- table unifies restaurant guests and hotel guests into one record keyed by
-- (restaurant_id, phone). MVP scope is visit history only -- staff still
-- manually picks a discount; nothing here feeds discount eligibility.
-- ---------------------------------------------------------------------------

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  phone text not null check (char_length(trim(phone)) > 0),
  name text,
  email text,
  visit_count integer not null default 0,
  total_spent numeric(12, 2) not null default 0,
  first_seen_at timestamptz not null default now(),
  last_visit_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, phone)
);

create index customers_restaurant_id_idx on public.customers (restaurant_id);

create trigger set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

alter table public.customers enable row level security;

create policy customers_select on public.customers for select to authenticated
  using (public.is_active_staff(restaurant_id, array['SERVICE', 'RESTRODESK', 'ADMIN', 'HOTELDESK']::public.app_role[]));

create policy customers_write on public.customers for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'ADMIN', 'HOTELDESK']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'ADMIN', 'HOTELDESK']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- Internal helpers (SECURITY DEFINER, no client grant -- same
-- internal/maintenance style as write_audit_log/recompute_order_totals).
-- Only called from inside other SECURITY DEFINER functions, never directly
-- via supabase.rpc.
-- ---------------------------------------------------------------------------

create or replace function public.upsert_customer_visit(
  p_restaurant_id uuid,
  p_phone text,
  p_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer_id uuid;
begin
  if coalesce(trim(p_phone), '') = '' then
    return null;
  end if;

  insert into public.customers (restaurant_id, phone, name, visit_count, last_visit_at)
  values (p_restaurant_id, trim(p_phone), nullif(trim(p_name), ''), 1, now())
  on conflict (restaurant_id, phone) do update
  set visit_count = customers.visit_count + 1,
      last_visit_at = now(),
      name = coalesce(customers.name, excluded.name)
  returning id into v_customer_id;

  return v_customer_id;
end;
$$;

create or replace function public.add_customer_spend(
  p_customer_id uuid,
  p_amount numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_customer_id is null or p_amount is null or p_amount <= 0 then
    return;
  end if;

  update public.customers set total_spent = total_spent + p_amount where id = p_customer_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- link_order_to_customer(): client-facing. Links an already-created dine-in
-- order to a customer by phone, looked up/created via upsert_customer_visit.
-- Used instead of adding a phone parameter to create_order_with_items, so
-- that function's signature never changes.
-- ---------------------------------------------------------------------------

create or replace function public.link_order_to_customer(
  p_order_id uuid,
  p_customer_phone text,
  p_customer_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_customer_id uuid;
begin
  select * into v_order from public.orders where id = p_order_id;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;

  v_customer_id := public.upsert_customer_visit(v_order.restaurant_id, p_customer_phone, p_customer_name);
  if v_customer_id is not null then
    update public.orders set customer_id = v_customer_id where id = p_order_id;
  end if;

  return v_customer_id;
end;
$$;

grant execute on function public.link_order_to_customer(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- New nullable columns linking existing entities to a customer. Purely
-- additive and safe -- no backfill needed, existing rows just stay null.
-- ---------------------------------------------------------------------------

alter table public.orders add column if not exists customer_id uuid references public.customers (id) on delete set null;
alter table public.room_bookings add column if not exists customer_id uuid references public.customers (id) on delete set null;
alter table public.customer_order_requests add column if not exists customer_phone text;
