-- Row Level Security for every application table.
--
-- Design: client-supplied role claims are never trusted. Every policy re-derives the
-- caller's role and restaurant membership from public.profiles (via auth.uid()) through
-- the SECURITY DEFINER helper below, which also means the lookup itself is immune to the
-- RLS it's used to implement (it runs with the function owner's privileges).

create or replace function public.is_active_staff(p_restaurant_id uuid, p_roles public.app_role[] default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active
      and p.restaurant_id = p_restaurant_id
      and (p_roles is null or p.role = any (p_roles))
  );
$$;

grant execute on function public.is_active_staff(uuid, public.app_role[]) to authenticated;

create or replace function public.current_restaurant_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select restaurant_id from public.profiles where id = auth.uid();
$$;

grant execute on function public.current_restaurant_id() to authenticated;

create or replace function public.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

grant execute on function public.current_role() to authenticated;

-- ---------------------------------------------------------------------------
-- Defense-in-depth triggers (beyond row-visibility policies)
-- ---------------------------------------------------------------------------

-- Only an active OWNER/ADMIN of the same restaurant may change someone's role,
-- restaurant_id, or is_active -- including their own. Prevents privilege escalation
-- even if a client manages to issue a raw UPDATE against profiles.
create or replace function public.profiles_prevent_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     or new.restaurant_id is distinct from old.restaurant_id
     or new.is_active is distinct from old.is_active
  then
    if not public.is_active_staff(old.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]) then
      raise exception 'Only an active OWNER/ADMIN of this restaurant may change role, restaurant_id, or is_active';
    end if;
  end if;
  return new;
end;
$$;

create trigger prevent_privilege_escalation
  before update on public.profiles
  for each row execute function public.profiles_prevent_privilege_escalation();

-- Kitchen staff may progress an order item's status but must never touch its price,
-- quantity, name, or which order/batch it belongs to.
create or replace function public.order_items_protect_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_role() = 'CHEF' then
    if new.item_name is distinct from old.item_name
       or new.variant_name is distinct from old.variant_name
       or new.unit_price is distinct from old.unit_price
       or new.quantity is distinct from old.quantity
       or new.addons is distinct from old.addons
       or new.order_id is distinct from old.order_id
       or new.order_batch_id is distinct from old.order_batch_id
    then
      raise exception 'Chefs may only update order item status';
    end if;
  end if;
  return new;
end;
$$;

create trigger protect_fields
  before update on public.order_items
  for each row execute function public.order_items_protect_fields();

-- Terminal order states are immutable: no further status changes once COMPLETED/CANCELLED.
create or replace function public.orders_prevent_terminal_status_change()
returns trigger
language plpgsql
as $$
begin
  if old.order_status in ('COMPLETED', 'CANCELLED') and new.order_status is distinct from old.order_status then
    raise exception 'Cannot change the status of a % order', old.order_status;
  end if;
  return new;
end;
$$;

create trigger prevent_terminal_status_change
  before update on public.orders
  for each row execute function public.orders_prevent_terminal_status_change();

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------

alter table public.restaurants enable row level security;
alter table public.profiles enable row level security;
alter table public.restaurant_settings enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_item_variants enable row level security;
alter table public.menu_item_addons enable row level security;
alter table public.orders enable row level security;
alter table public.order_batches enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_status_history enable row level security;
alter table public.order_status_history enable row level security;
alter table public.discounts enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.payment_refunds enable row level security;
alter table public.notifications enable row level security;
alter table public.inventory_ingredients enable row level security;
alter table public.inventory_transactions enable row level security;
alter table public.recipes enable row level security;
alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.expenses enable row level security;
alter table public.audit_logs enable row level security;

-- ---------------------------------------------------------------------------
-- restaurants: readable by its own staff; mutable by OWNER/ADMIN only.
-- Row creation happens through the create_restaurant_and_owner() RPC (SECURITY DEFINER),
-- never a direct client INSERT.
-- ---------------------------------------------------------------------------

create policy restaurants_select on public.restaurants
  for select to authenticated
  using (public.is_active_staff(id));

create policy restaurants_update on public.restaurants
  for update to authenticated
  using (public.is_active_staff(id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(id, array['OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy profiles_select_same_restaurant_admin on public.profiles
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- A signed-up user may create their own profile row (e.g. the owner of a brand-new
-- restaurant). OWNER/ADMIN may also pre-create a staff profile row within their own
-- restaurant (paired with a service-role Edge Function that creates the auth.users row).
create policy profiles_insert_self_or_admin on public.profiles
  for insert to authenticated
  with check (
    id = auth.uid()
    or public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[])
  );

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- restaurant_settings: every active staff member can read (e.g. waiter cart needs tax
-- %); only OWNER/ADMIN can change tax/service charge/invoice sequencing.
-- ---------------------------------------------------------------------------

create policy restaurant_settings_select on public.restaurant_settings
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

create policy restaurant_settings_update on public.restaurant_settings
  for update to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- restaurant_tables: all staff read; only OWNER/ADMIN manage directly. Waiter-driven
-- status changes (occupy/free a table) happen through the order RPCs, which run
-- SECURITY DEFINER and validate the caller's role internally.
-- ---------------------------------------------------------------------------

create policy restaurant_tables_select on public.restaurant_tables
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

create policy restaurant_tables_insert on public.restaurant_tables
  for insert to authenticated
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy restaurant_tables_update on public.restaurant_tables
  for update to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy restaurant_tables_delete on public.restaurant_tables
  for delete to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- Menu: all staff read (waiter ordering, kitchen reference); only OWNER/ADMIN write.
-- Applies identically to categories, items, variants, and add-ons.
-- ---------------------------------------------------------------------------

create policy menu_categories_select on public.menu_categories
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

create policy menu_categories_write on public.menu_categories
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy menu_items_select on public.menu_items
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

create policy menu_items_write on public.menu_items
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy menu_item_variants_select on public.menu_item_variants
  for select to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_variants.menu_item_id
        and public.is_active_staff(mi.restaurant_id)
    )
  );

create policy menu_item_variants_write on public.menu_item_variants
  for all to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_variants.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[])
    )
  )
  with check (
    exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_variants.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[])
    )
  );

create policy menu_item_addons_select on public.menu_item_addons
  for select to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_addons.menu_item_id
        and public.is_active_staff(mi.restaurant_id)
    )
  );

create policy menu_item_addons_write on public.menu_item_addons
  for all to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_addons.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[])
    )
  )
  with check (
    exists (
      select 1 from public.menu_items mi
      where mi.id = menu_item_addons.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[])
    )
  );

-- ---------------------------------------------------------------------------
-- Orders / batches / items: visible to all active staff of the restaurant (waiters and
-- chefs both need restaurant-wide visibility for coverage and kitchen display).
--
-- WAITER and CHEF never get a direct INSERT/UPDATE grant here. Every write they make
-- (submitting an order, adding a batch, progressing an item's status, requesting a
-- bill) goes through a SECURITY DEFINER RPC in 0009_rpc_functions.sql, which runs with
-- the table owner's privileges (so it is unaffected by these policies) and does its own
-- explicit role check before writing. That keeps every state transition validated in
-- one place instead of split between RLS and ad hoc client logic. OWNER/ADMIN keep a
-- direct write grant for corrections via the admin dashboard.
-- ---------------------------------------------------------------------------

create policy orders_select on public.orders
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

create policy orders_insert on public.orders
  for insert to authenticated
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy orders_update on public.orders
  for update to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy order_batches_select on public.order_batches
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

create policy order_batches_insert on public.order_batches
  for insert to authenticated
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy order_items_select on public.order_items
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

create policy order_items_insert on public.order_items
  for insert to authenticated
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- The protect_fields trigger above is a second line of defense for this policy: even an
-- OWNER/ADMIN-initiated bulk edit, or any future policy change, can't make a CHEF-raised
-- update touch anything but status.
create policy order_items_update on public.order_items
  for update to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy order_item_status_history_select on public.order_item_status_history
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

create policy order_status_history_select on public.order_status_history
  for select to authenticated
  using (public.is_active_staff(restaurant_id));

-- ---------------------------------------------------------------------------
-- discounts: WAITER can read (to apply an authorized discount at order time);
-- only OWNER/ADMIN define them.
-- ---------------------------------------------------------------------------

create policy discounts_select on public.discounts
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]));

create policy discounts_write on public.discounts
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- Billing: invoices, invoice_items, payments, payment_refunds are OWNER/ADMIN only.
-- CHEF and WAITER have no access at all, per spec section 18.
-- ---------------------------------------------------------------------------

create policy invoices_all on public.invoices
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy invoice_items_all on public.invoice_items
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy payments_all on public.payments
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy payment_refunds_all on public.payment_refunds
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- notifications: a user sees what was sent to them directly, or broadcast to their
-- role within their restaurant. Creation happens via RPCs/triggers (SECURITY DEFINER),
-- not direct client inserts -- so there is no insert policy here.
-- ---------------------------------------------------------------------------

create policy notifications_select on public.notifications
  for select to authenticated
  using (
    recipient_id = auth.uid()
    or (recipient_role = public.current_role() and public.is_active_staff(restaurant_id))
  );

create policy notifications_update_mark_read on public.notifications
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Inventory & suppliers & purchases: OWNER/ADMIN only (spec section 14 scopes this
-- module to the owner/admin role; chefs/waiters have no inventory UI in this release).
-- ---------------------------------------------------------------------------

create policy inventory_ingredients_all on public.inventory_ingredients
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy suppliers_all on public.suppliers
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy purchases_all on public.purchases
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create policy inventory_transactions_select on public.inventory_transactions
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- recipes key off the menu item's restaurant, same pattern as menu_item_variants.
create policy recipes_select on public.recipes
  for select to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[])
    )
  );

create policy recipes_write on public.recipes
  for all to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[])
    )
  )
  with check (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[])
    )
  );

-- ---------------------------------------------------------------------------
-- expenses: OWNER/ADMIN only.
-- ---------------------------------------------------------------------------

create policy expenses_all on public.expenses
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- audit_logs: OWNER/ADMIN read-only. Writes only via write_audit_log() (SECURITY
-- DEFINER) -- no insert/update/delete policy exists for any role.
-- ---------------------------------------------------------------------------

create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (restaurant_id is not null and public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));
