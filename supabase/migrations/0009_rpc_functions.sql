-- Atomic, server-trusted operations. These are SECURITY DEFINER so they can write
-- across multiple tables in one transaction, but each one re-validates the caller's
-- role/restaurant membership itself (via public.is_active_staff / current_role) before
-- doing anything -- SECURITY DEFINER bypasses RLS, it does not bypass authorization.
--
-- Menu item/variant/add-on prices are always looked up server-side here, never taken
-- from client input, so a forged price in a request body cannot reach an order.

-- ---------------------------------------------------------------------------
-- Restaurant bootstrap: a freshly signed-up auth user creates their own restaurant
-- and becomes its OWNER. Only works once per user (no existing profile row).
-- ---------------------------------------------------------------------------

create or replace function public.create_restaurant_and_owner(
  p_restaurant_name text,
  p_full_name text,
  p_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant_id uuid;
  v_email text;
begin
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'This account already has a profile';
  end if;

  select email into v_email from auth.users where id = auth.uid();
  if v_email is null then
    raise exception 'No authenticated user';
  end if;

  insert into public.restaurants (name) values (p_restaurant_name)
  returning id into v_restaurant_id;

  insert into public.restaurant_settings (restaurant_id) values (v_restaurant_id);

  insert into public.profiles (id, restaurant_id, full_name, email, phone, role)
  values (auth.uid(), v_restaurant_id, p_full_name, v_email, p_phone, 'OWNER');

  perform public.write_audit_log(
    v_restaurant_id, auth.uid(), 'CREATE', 'restaurant', v_restaurant_id,
    jsonb_build_object('name', p_restaurant_name)
  );

  return v_restaurant_id;
end;
$$;

grant execute on function public.create_restaurant_and_owner(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Shared helper: price a jsonb array of requested items against the live menu and
-- insert them as order_items under the given batch. Each element of p_items:
--   { "menu_item_id": uuid, "variant_id": uuid|null, "quantity": int,
--     "addon_ids": uuid[]|null, "special_instructions": text|null }
-- ---------------------------------------------------------------------------

create or replace function public.insert_priced_order_items(
  p_restaurant_id uuid,
  p_order_id uuid,
  p_order_batch_id uuid,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_menu_item record;
  v_variant record;
  v_quantity integer;
  v_unit_price numeric(10, 2);
  v_variant_name text;
  v_addons jsonb;
begin
  if jsonb_array_length(p_items) = 0 then
    raise exception 'An order must contain at least one item';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity is null or v_quantity <= 0 then
      raise exception 'Item quantity must be a positive integer';
    end if;

    select id, name, base_price into v_menu_item
    from public.menu_items
    where id = (v_item ->> 'menu_item_id')::uuid
      and restaurant_id = p_restaurant_id
      and is_available
      and not is_archived;
    if v_menu_item.id is null then
      raise exception 'Menu item % is not available', v_item ->> 'menu_item_id';
    end if;

    v_unit_price := v_menu_item.base_price;
    v_variant_name := null;

    if v_item ->> 'variant_id' is not null then
      select id, name, price into v_variant
      from public.menu_item_variants
      where id = (v_item ->> 'variant_id')::uuid
        and menu_item_id = v_menu_item.id
        and is_available;
      if v_variant.id is null then
        raise exception 'Variant % is not available for this item', v_item ->> 'variant_id';
      end if;
      v_unit_price := v_variant.price;
      v_variant_name := v_variant.name;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object('name', a.name, 'price', a.price)), '[]'::jsonb)
    into v_addons
    from public.menu_item_addons a
    where a.menu_item_id = v_menu_item.id
      and a.is_available
      and a.id in (
        select (x)::uuid from jsonb_array_elements_text(coalesce(v_item -> 'addon_ids', '[]'::jsonb)) x
      );

    insert into public.order_items (
      restaurant_id, order_id, order_batch_id, menu_item_id, variant_id,
      item_name, variant_name, unit_price, quantity, addons, special_instructions
    ) values (
      p_restaurant_id, p_order_id, p_order_batch_id, v_menu_item.id,
      (v_item ->> 'variant_id')::uuid, v_menu_item.name, v_variant_name, v_unit_price,
      v_quantity, v_addons, v_item ->> 'special_instructions'
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Recompute an order's aggregate totals from its non-cancelled items plus the
-- restaurant's configured tax / service charge percentages and any applied discount.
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

  v_service_charge := round(v_subtotal * v_settings.service_charge_percent / 100, 2);
  v_tax := round((v_subtotal - v_order.discount_amount + v_service_charge) * v_settings.tax_percent / 100, 2);
  v_total := v_subtotal - v_order.discount_amount + v_service_charge + v_tax;

  update public.orders
  set subtotal = v_subtotal,
      service_charge = v_service_charge,
      tax_amount = v_tax,
      total_amount = greatest(v_total, 0)
  where id = p_order_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Move an order's aggregate status forward based on its items' statuses. Never called
-- once BILL_REQUESTED/COMPLETED/CANCELLED (item edits are blocked by then).
-- ---------------------------------------------------------------------------

create or replace function public.recompute_order_status(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current public.order_status;
  v_total_active integer;
  v_served integer;
  v_ready_or_served integer;
  v_untouched integer;
begin
  select order_status into v_current from public.orders where id = p_order_id;
  if v_current in ('BILL_REQUESTED', 'COMPLETED', 'CANCELLED') then
    return;
  end if;

  select count(*) filter (where status <> 'CANCELLED'),
         count(*) filter (where status = 'SERVED'),
         count(*) filter (where status in ('READY', 'SERVED')),
         count(*) filter (where status = 'NEW')
  into v_total_active, v_served, v_ready_or_served, v_untouched
  from public.order_items
  where order_id = p_order_id;

  if v_total_active = 0 then
    return;
  elsif v_served = v_total_active then
    update public.orders set order_status = 'SERVED' where id = p_order_id;
  elsif v_ready_or_served = v_total_active then
    update public.orders set order_status = 'READY' where id = p_order_id;
  elsif v_untouched = v_total_active then
    update public.orders set order_status = 'OPEN' where id = p_order_id;
  else
    update public.orders set order_status = 'IN_PROGRESS' where id = p_order_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- create_order_with_items: the waiter's "submit order" action. Atomically creates the
-- order, its first batch, and its items; marks the table OCCUPIED; is idempotent via
-- p_idempotency_key so a retried request after a dropped connection is a no-op.
-- ---------------------------------------------------------------------------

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
  if not public.is_active_staff(v_restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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
    if v_table.status <> 'AVAILABLE' then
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

grant execute on function public.create_order_with_items(
  uuid, text, integer, public.order_type, jsonb, text, uuid
) to authenticated;

-- ---------------------------------------------------------------------------
-- add_order_batch: "waiter adds more items to an existing open order" -- sends only the
-- NEW items as a fresh kitchen ticket; never resends previously submitted items.
-- ---------------------------------------------------------------------------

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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to modify this order';
  end if;
  if v_order.order_status in ('BILL_REQUESTED', 'COMPLETED', 'CANCELLED') then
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

grant execute on function public.add_order_batch(uuid, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- update_order_item_status: validated item-level transitions for the kitchen (and
-- WAITER marking an item SERVED once delivered to the table).
-- ---------------------------------------------------------------------------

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
  if not public.is_active_staff(v_item.restaurant_id, array['CHEF', 'WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED') then
    raise exception 'Cannot change items on a % order', v_order.order_status;
  end if;

  if v_role in ('OWNER', 'ADMIN') then
    v_allowed := true;
  elsif v_role = 'CHEF' then
    v_allowed := (v_item.status, p_new_status) in (
      ('NEW', 'ACCEPTED'), ('ACCEPTED', 'PREPARING'), ('PREPARING', 'READY'),
      ('NEW', 'CANCELLED'), ('ACCEPTED', 'CANCELLED'), ('PREPARING', 'CANCELLED')
    );
  elsif v_role = 'WAITER' then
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

grant execute on function public.update_order_item_status(uuid, public.order_item_status) to authenticated;

-- ---------------------------------------------------------------------------
-- request_bill: waiter asks for the check; notifies OWNER/ADMIN; flags the table.
-- ---------------------------------------------------------------------------

create or replace function public.request_bill(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_role public.app_role;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED') then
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

grant execute on function public.request_bill(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- apply_order_discount: WAITER/OWNER/ADMIN. The discount's type/value is always read
-- from the discounts table server-side (never trusted from client input) so a WAITER
-- can only ever apply a discount the restaurant has actually defined and activated.
-- Pass p_discount_id = null to clear a previously applied discount.
-- ---------------------------------------------------------------------------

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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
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

grant execute on function public.apply_order_discount(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- generate_invoice: OWNER/ADMIN only. Snapshots order_items + the restaurant's current
-- tax/service-charge percentages into an immutable invoice so later menu or settings
-- edits never retroactively change a historical bill. Invoice numbers are sequential
-- and allocated under a row lock on restaurant_settings to avoid collisions.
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
  if not public.is_active_staff(v_order.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]) then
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
    total_amount, tax_percent_snapshot, service_charge_percent_snapshot, issued_by
  ) values (
    v_order.restaurant_id, p_order_id, v_invoice_number, v_table_number, v_waiter_name,
    v_order.customer_name, v_order.subtotal, v_order.discount_amount, v_order.service_charge,
    v_order.tax_amount, v_order.total_amount, v_settings.tax_percent, v_settings.service_charge_percent,
    auth.uid()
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

grant execute on function public.generate_invoice(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Idempotent inventory deduction for a completed order. The partial unique index on
-- inventory_transactions(reference_order_item_id, ingredient_id) WHERE type =
-- 'CONSUMPTION' guarantees ON CONFLICT DO NOTHING makes re-running this a no-op.
-- ---------------------------------------------------------------------------

create or replace function public.deduct_inventory_for_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant_id uuid;
  v_row record;
begin
  select restaurant_id into v_restaurant_id from public.orders where id = p_order_id;

  for v_row in
    select oi.id as order_item_id, r.ingredient_id, r.quantity_required * oi.quantity as total_needed
    from public.order_items oi
    join public.recipes r on r.menu_item_id = oi.menu_item_id
    where oi.order_id = p_order_id and oi.status <> 'CANCELLED'
  loop
    insert into public.inventory_transactions (
      restaurant_id, ingredient_id, type, quantity_change, reference_order_id,
      reference_order_item_id, notes
    ) values (
      v_restaurant_id, v_row.ingredient_id, 'CONSUMPTION', -v_row.total_needed, p_order_id,
      v_row.order_item_id, 'Auto-deducted on order completion'
    )
    on conflict (reference_order_item_id, ingredient_id)
      where type = 'CONSUMPTION' and reference_order_item_id is not null
      do nothing;

    if found then
      update public.inventory_ingredients
      set current_stock = greatest(current_stock - v_row.total_needed, 0)
      where id = v_row.ingredient_id;
    end if;
  end loop;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body)
  select v_restaurant_id, r, 'LOW_STOCK', 'Low stock: ' || i.name,
         'Current stock ' || i.current_stock || ' ' || i.unit
  from public.inventory_ingredients i
  cross join unnest(array['OWNER', 'ADMIN']::public.app_role[]) r
  join public.restaurant_settings s on s.restaurant_id = i.restaurant_id and s.low_stock_notifications_enabled
  where i.restaurant_id = v_restaurant_id
    and i.low_stock_threshold is not null
    and i.current_stock <= i.low_stock_threshold
    and i.id in (
      select r2.ingredient_id from public.recipes r2
      join public.order_items oi2 on oi2.menu_item_id = r2.menu_item_id
      where oi2.order_id = p_order_id
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- record_payment: OWNER/ADMIN only. Supports partial/split payments; flips the
-- invoice's payment_status and, once fully paid, closes the order and runs inventory
-- deduction (itself idempotent, so safe even if record_payment is ever retried).
-- ---------------------------------------------------------------------------

create or replace function public.record_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_method public.payment_method,
  p_reference_number text default null,
  p_notes text default null,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice record;
  v_existing_payment_id uuid;
  v_payment_id uuid;
  v_total_paid numeric(12, 2);
begin
  select * into v_invoice from public.invoices where id = p_invoice_id for update;
  if v_invoice.id is null then
    raise exception 'Invoice not found';
  end if;
  if not public.is_active_staff(v_invoice.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to record payments';
  end if;
  if v_invoice.payment_status = 'PAID' then
    raise exception 'Invoice is already fully paid';
  end if;
  if p_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_payment_id from public.payments
    where invoice_id = p_invoice_id and create_idempotency_key = p_idempotency_key;
    if v_existing_payment_id is not null then
      return v_existing_payment_id;
    end if;
  end if;

  select coalesce(sum(amount), 0) into v_total_paid from public.payments where invoice_id = p_invoice_id;
  if v_total_paid + p_amount > v_invoice.total_amount then
    raise exception 'Payment of % would exceed the invoice total of %', p_amount, v_invoice.total_amount;
  end if;

  insert into public.payments (restaurant_id, invoice_id, amount, method, reference_number, notes, received_by, create_idempotency_key)
  values (v_invoice.restaurant_id, p_invoice_id, p_amount, p_method, p_reference_number, p_notes, auth.uid(), p_idempotency_key)
  returning id into v_payment_id;

  v_total_paid := v_total_paid + p_amount;

  update public.invoices
  set payment_status = case
    when v_total_paid >= total_amount then 'PAID'::public.payment_status
    else 'PARTIALLY_PAID'::public.payment_status
  end
  where id = p_invoice_id;

  if v_total_paid >= v_invoice.total_amount then
    update public.orders
    set order_status = 'COMPLETED', closed_at = now()
    where id = v_invoice.order_id;

    perform public.deduct_inventory_for_order(v_invoice.order_id);

    insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id)
    select v_invoice.restaurant_id, r, 'PAYMENT_RECORDED', 'Invoice ' || v_invoice.invoice_number || ' paid in full', null, v_invoice.order_id
    from unnest(array['OWNER', 'ADMIN']::public.app_role[]) r;
  end if;

  perform public.write_audit_log(v_invoice.restaurant_id, auth.uid(), 'RECORD_PAYMENT', 'payment', v_payment_id,
    jsonb_build_object('invoice_id', p_invoice_id, 'amount', p_amount, 'method', p_method));

  return v_payment_id;
end;
$$;

grant execute on function public.record_payment(
  uuid, numeric, public.payment_method, text, text, uuid
) to authenticated;

-- ---------------------------------------------------------------------------
-- close_table: explicit "ready for reuse" step. Refuses if the table's current open
-- order isn't COMPLETED/CANCELLED yet (i.e. the bill isn't settled) -- enforces
-- spec section 11's three-condition rule at the database layer, not just in the UI.
-- ---------------------------------------------------------------------------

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
  if not public.is_active_staff(v_table.restaurant_id, array['WAITER', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;

  select count(*) into v_open_order_count from public.orders
  where table_id = p_table_id and order_status not in ('COMPLETED', 'CANCELLED');

  if v_open_order_count > 0 then
    raise exception 'Table has % unsettled order(s); cannot close', v_open_order_count;
  end if;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = p_table_id;
end;
$$;

grant execute on function public.close_table(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- process_refund: OWNER/ADMIN only. Caps a refund at what remains un-refunded on the
-- originating payment.
-- ---------------------------------------------------------------------------

create or replace function public.process_refund(
  p_payment_id uuid,
  p_amount numeric,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment record;
  v_already_refunded numeric(12, 2);
  v_invoice_paid numeric(12, 2);
  v_invoice_refunded numeric(12, 2);
  v_refund_id uuid;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Payment not found';
  end if;
  if not public.is_active_staff(v_payment.restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to process refunds';
  end if;

  -- A single refund can never exceed what remains un-refunded on THIS payment.
  select coalesce(sum(amount), 0) into v_already_refunded from public.payment_refunds where payment_id = p_payment_id;
  if v_already_refunded + p_amount > v_payment.amount then
    raise exception 'Refund of % would exceed the remaining refundable amount of %', p_amount, v_payment.amount - v_already_refunded;
  end if;

  insert into public.payment_refunds (restaurant_id, payment_id, amount, reason, refunded_by)
  values (v_payment.restaurant_id, p_payment_id, p_amount, p_reason, auth.uid())
  returning id into v_refund_id;

  -- The invoice as a whole only flips to REFUNDED once every payment on it has been
  -- refunded in full -- refunding just one of several split payments must not mark an
  -- otherwise-still-paid invoice as REFUNDED.
  select coalesce(sum(amount), 0) into v_invoice_paid from public.payments where invoice_id = v_payment.invoice_id;
  select coalesce(sum(pr.amount), 0) into v_invoice_refunded
  from public.payment_refunds pr
  join public.payments p on p.id = pr.payment_id
  where p.invoice_id = v_payment.invoice_id;

  if v_invoice_refunded >= v_invoice_paid then
    update public.invoices set payment_status = 'REFUNDED' where id = v_payment.invoice_id;
  end if;

  perform public.write_audit_log(v_payment.restaurant_id, auth.uid(), 'REFUND', 'payment', p_payment_id,
    jsonb_build_object('amount', p_amount, 'reason', p_reason));

  return v_refund_id;
end;
$$;

grant execute on function public.process_refund(uuid, numeric, text) to authenticated;
