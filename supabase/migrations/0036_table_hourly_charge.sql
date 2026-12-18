-- ---------------------------------------------------------------------------
-- Per-hour table occupancy charge. An opt-in restaurant feature
-- (restaurant_settings.hourly_table_charge_enabled, default off): staff may add
-- a time-based charge to a dine-in order based on how long its table has been
-- OCCUPIED, priced off an admin-managed list of preset hourly rates
-- (table_hourly_rates). The charge folds into the order's taxable base
-- alongside the item subtotal, exactly like a discount or a service charge
-- already does, so tax/service-charge percentages apply to it too.
--
-- Occupancy is tracked by a new restaurant_tables.occupied_at timestamp,
-- stamped/cleared by a BEFORE UPDATE trigger that fires on *every* status
-- change to restaurant_tables -- regardless of which RPC (or a raw client
-- .update()) performs it -- so it can never drift out of sync with
-- table_status the way a value set only inside one specific RPC could.
-- ---------------------------------------------------------------------------

alter table public.restaurant_settings
  add column hourly_table_charge_enabled boolean not null default false;

-- ---------------------------------------------------------------------------
-- table_hourly_rates: admin-managed preset rate list (e.g. "NPR 100/hr",
-- "NPR 150/hr") a restaurant picks from when applying the charge. Presets only
-- -- the actual rate used on an order is still passed explicitly to
-- apply_table_hourly_charge() and stored on the order itself, so changing or
-- removing a preset later never alters an order that already applied one.
-- ---------------------------------------------------------------------------

create table public.table_hourly_rates (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  rate numeric(10, 2) not null check (rate > 0),
  created_at timestamptz not null default now(),
  unique (restaurant_id, rate)
);

create index table_hourly_rates_restaurant_id_idx on public.table_hourly_rates (restaurant_id);

alter table public.table_hourly_rates enable row level security;

create policy table_hourly_rates_select on public.table_hourly_rates for select to authenticated
  using (public.is_active_staff(restaurant_id, array['SERVICE', 'RESTRODESK', 'ADMIN']::public.app_role[]));

create policy table_hourly_rates_write on public.table_hourly_rates for all to authenticated
  using (public.is_active_staff(restaurant_id, array['ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- restaurant_tables.occupied_at: set the instant a table transitions INTO
-- OCCUPIED, cleared the instant it transitions to anything else. Covers every
-- status-changing update regardless of call site (create_order_with_items,
-- resume_held_order, merge_tables, transfer_order_table, a raw admin
-- correction, ...) -- that's the whole point, so this is a plain BEFORE UPDATE
-- trigger, not logic duplicated inside each RPC.
-- ---------------------------------------------------------------------------

alter table public.restaurant_tables add column occupied_at timestamptz;

create or replace function public.set_table_occupied_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'OCCUPIED' and (old.status is distinct from 'OCCUPIED') then
    new.occupied_at := now();
  elsif new.status <> 'OCCUPIED' then
    new.occupied_at := null;
  end if;
  return new;
end;
$$;

create trigger set_table_occupied_at
  before update on public.restaurant_tables
  for each row execute function public.set_table_occupied_at();

-- ---------------------------------------------------------------------------
-- orders: the hourly charge actually applied, mirroring the discount columns
-- already on this table (hourly_rate/hourly_occupied_hours are the inputs,
-- hourly_charge_amount is the derived money value recompute_order_totals()
-- folds into the taxable base below).
-- ---------------------------------------------------------------------------

alter table public.orders add column hourly_rate numeric(10, 2);
alter table public.orders add column hourly_occupied_hours numeric(6, 2);
alter table public.orders add column hourly_charge_amount numeric(12, 2);

-- ---------------------------------------------------------------------------
-- recompute_order_totals: fold hourly_charge_amount into the taxable base
-- alongside the item subtotal. subtotal itself keeps meaning "items only" --
-- it is not redefined to include the hourly charge, so existing invoices/
-- reports that read orders.subtotal as the item total keep working unchanged.
-- Everything else (the subtotal-from-order_items query, the final update)
-- is byte-identical to the 0009 definition.
--
-- This function has no is_active_staff check of its own -- it's only ever
-- invoked internally (via `perform`) by other SECURITY DEFINER RPCs that have
-- already authorized the caller against the order's own restaurant_id, never
-- called directly from the client. Postgres grants EXECUTE on new functions
-- to PUBLIC by default, which would otherwise let any authenticated user call
-- it directly on another restaurant's order and force-write its totals
-- (bypassing RLS, since it's SECURITY DEFINER) -- the revoke below closes that
-- off. This gap predates this migration (present since 0009), but this is
-- where the function's body is already being touched, so it's fixed here too.
-- ---------------------------------------------------------------------------

create or replace function public.recompute_order_totals(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_settings record;
  v_subtotal numeric(12, 2);
  v_taxable_base numeric(12, 2);
  v_service_charge numeric(12, 2);
  v_tax numeric(12, 2);
  v_total numeric(12, 2);
begin
  select * into v_order from public.orders where id = p_order_id;
  select * into v_settings from public.restaurant_settings where restaurant_id = v_order.restaurant_id;

  select coalesce(sum(
    (oi.unit_price + coalesce((select sum((a ->> 'price')::numeric) from jsonb_array_elements(oi.addons) a), 0))
    * oi.quantity
  ), 0)
  into v_subtotal
  from public.order_items oi
  where oi.order_id = p_order_id and oi.status <> 'CANCELLED';

  v_taxable_base := v_subtotal + coalesce(v_order.hourly_charge_amount, 0);
  v_service_charge := round(v_taxable_base * v_settings.service_charge_percent / 100, 2);
  v_tax := round((v_taxable_base - v_order.discount_amount + v_service_charge) * v_settings.tax_percent / 100, 2);
  v_total := v_taxable_base - v_order.discount_amount + v_service_charge + v_tax;

  update public.orders
  set subtotal = v_subtotal,
      service_charge = v_service_charge,
      tax_amount = v_tax,
      total_amount = greatest(v_total, 0)
  where id = p_order_id;
end;
$$;

revoke execute on function public.recompute_order_totals(uuid) from public;

-- ---------------------------------------------------------------------------
-- apply_table_hourly_charge: SERVICE/RESTRODESK/ADMIN. Prices the hourly
-- charge off the table's occupied_at timestamp and a staff-chosen rate, which
-- must match one of the restaurant's table_hourly_rates presets -- unlike a
-- discount amount (free-form for RESTRODESK/ADMIN), this is reachable by the
-- lower-trust SERVICE role too, so the rate is a server-side whitelist, not
-- just a UI convenience. Deliberately does NOT block BILL_REQUESTED, unlike
-- apply_order_discount -- this is normally applied right when the bill is
-- requested, once occupancy time is final.
-- ---------------------------------------------------------------------------

create or replace function public.apply_table_hourly_charge(
  p_order_id uuid,
  p_hourly_rate numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_settings record;
  v_occupied_at timestamptz;
  v_hours numeric;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;

  select * into v_settings from public.restaurant_settings where restaurant_id = v_order.restaurant_id;
  if not v_settings.hourly_table_charge_enabled then
    raise exception 'Hourly table charge is not enabled for this restaurant';
  end if;

  if v_order.table_id is null then
    raise exception 'This order has no table to measure occupancy for';
  end if;

  select occupied_at into v_occupied_at from public.restaurant_tables where id = v_order.table_id;
  if v_occupied_at is null then
    raise exception 'Table is not currently tracked as occupied';
  end if;

  if exists (select 1 from public.invoices where order_id = p_order_id) then
    raise exception 'An invoice already exists for this order';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED') then
    raise exception 'Cannot change the hourly charge on a % order', v_order.order_status;
  end if;

  if p_hourly_rate <= 0 then
    raise exception 'Hourly rate must be greater than zero';
  end if;
  if not exists (
    select 1 from public.table_hourly_rates
    where restaurant_id = v_order.restaurant_id and rate = p_hourly_rate
  ) then
    raise exception 'Hourly rate is not one of this restaurant''s configured presets';
  end if;

  v_hours := extract(epoch from (now() - v_occupied_at)) / 3600.0;

  update public.orders
  set hourly_rate = p_hourly_rate,
      hourly_occupied_hours = round(v_hours, 2),
      hourly_charge_amount = round(p_hourly_rate * v_hours, 2)
  where id = p_order_id;

  perform public.recompute_order_totals(p_order_id);

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'UPDATE', 'order', p_order_id,
    jsonb_build_object('hourly_rate', p_hourly_rate));
end;
$$;

grant execute on function public.apply_table_hourly_charge(uuid, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- remove_table_hourly_charge: clears a previously applied hourly charge. Same
-- auth/invoice-exists/terminal-status guards as apply_table_hourly_charge, but
-- doesn't need the enabled flag or table/occupied_at checks -- clearing a
-- charge must always be possible even if the table has since been vacated or
-- the feature toggled off since it was applied.
-- ---------------------------------------------------------------------------

create or replace function public.remove_table_hourly_charge(p_order_id uuid)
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
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;

  if exists (select 1 from public.invoices where order_id = p_order_id) then
    raise exception 'An invoice already exists for this order';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED') then
    raise exception 'Cannot change the hourly charge on a % order', v_order.order_status;
  end if;

  update public.orders
  set hourly_rate = null,
      hourly_occupied_hours = null,
      hourly_charge_amount = null
  where id = p_order_id;

  perform public.recompute_order_totals(p_order_id);

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'UPDATE', 'order', p_order_id,
    jsonb_build_object('hourly_rate', null));
end;
$$;

grant execute on function public.remove_table_hourly_charge(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- invoices: freeze the hourly charge actually applied at invoice-generation
-- time, same immutable-snapshot treatment as every other invoice column.
-- ---------------------------------------------------------------------------

alter table public.invoices add column hourly_rate_snapshot numeric(10, 2);
alter table public.invoices add column hourly_occupied_hours_snapshot numeric(6, 2);
alter table public.invoices add column hourly_charge_amount_snapshot numeric(12, 2);

-- ---------------------------------------------------------------------------
-- generate_invoice: also copy the order's hourly charge fields into the new
-- snapshot columns. Everything else (numbering, invoice_items, authorization,
-- status checks) is byte-identical to the 0023 definition.
-- ---------------------------------------------------------------------------

create or replace function public.generate_invoice(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_settings record;
  v_table_number text;
  v_waiter_name text;
  v_seq bigint;
  v_invoice_number text;
  v_invoice_id uuid;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to generate invoices';
  end if;
  if exists (select 1 from public.invoices where order_id = p_order_id) then
    raise exception 'An invoice already exists for this order';
  end if;
  if v_order.order_status not in ('BILL_REQUESTED', 'SERVED', 'READY') then
    raise exception 'Order must be served or have a bill request before invoicing (currently %)', v_order.order_status;
  end if;

  select * into v_settings from public.restaurant_settings
  where restaurant_id = v_order.restaurant_id for update;

  select table_number into v_table_number from public.restaurant_tables where id = v_order.table_id;
  select full_name into v_waiter_name from public.profiles where id = v_order.waiter_id;

  v_seq := v_settings.next_invoice_sequence;
  v_invoice_number := v_settings.invoice_prefix || '-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');

  update public.restaurant_settings
  set next_invoice_sequence = next_invoice_sequence + 1
  where restaurant_id = v_order.restaurant_id;

  insert into public.invoices (
    restaurant_id, order_id, invoice_number, table_number_snapshot, waiter_name_snapshot,
    customer_name_snapshot, subtotal, discount_amount, service_charge_amount, tax_amount,
    total_amount, tax_percent_snapshot, service_charge_percent_snapshot, issued_by,
    hourly_rate_snapshot, hourly_occupied_hours_snapshot, hourly_charge_amount_snapshot
  ) values (
    v_order.restaurant_id, p_order_id, v_invoice_number, v_table_number, v_waiter_name,
    v_order.customer_name, v_order.subtotal, v_order.discount_amount, v_order.service_charge,
    v_order.tax_amount, v_order.total_amount, v_settings.tax_percent, v_settings.service_charge_percent,
    auth.uid(),
    v_order.hourly_rate, v_order.hourly_occupied_hours, v_order.hourly_charge_amount
  )
  returning id into v_invoice_id;

  insert into public.invoice_items (restaurant_id, invoice_id, order_item_id, item_name, variant_name, unit_price, quantity, addons, line_total)
  select
    v_order.restaurant_id, v_invoice_id, oi.id, oi.item_name, oi.variant_name, oi.unit_price, oi.quantity, oi.addons,
    (oi.unit_price + coalesce((select sum((a ->> 'price')::numeric) from jsonb_array_elements(oi.addons) a), 0)) * oi.quantity
  from public.order_items oi
  where oi.order_id = p_order_id and oi.status <> 'CANCELLED';

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'GENERATE_INVOICE', 'invoice', v_invoice_id,
    jsonb_build_object('invoice_number', v_invoice_number, 'order_id', p_order_id));

  return v_invoice_id;
end;
$$;
