-- ---------------------------------------------------------------------------
-- Give FRONTDESK the same access as OWNER/ADMIN to the Billing, Inventory, and
-- Expenses modules. These were originally scoped to OWNER/ADMIN only (see
-- 0008_rls_policies.sql), but front-desk staff handle cashier/billing duties
-- day to day and need the same screens.
-- ---------------------------------------------------------------------------

-- Billing: discounts, invoices, invoice_items, payments, payment_refunds.

drop policy if exists discounts_select on public.discounts;
create policy discounts_select on public.discounts
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists discounts_write on public.discounts;
create policy discounts_write on public.discounts
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists invoices_all on public.invoices;
create policy invoices_all on public.invoices
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists invoice_items_all on public.invoice_items;
create policy invoice_items_all on public.invoice_items
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists payments_all on public.payments;
create policy payments_all on public.payments
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists payment_refunds_all on public.payment_refunds;
create policy payment_refunds_all on public.payment_refunds
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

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
  if not public.is_active_staff(v_order.restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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
  if not public.is_active_staff(v_invoice.restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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
  if not public.is_active_staff(v_payment.restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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

-- Inventory: ingredients, suppliers, purchases, inventory_transactions, recipes.

drop policy if exists inventory_ingredients_all on public.inventory_ingredients;
create policy inventory_ingredients_all on public.inventory_ingredients
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists suppliers_all on public.suppliers;
create policy suppliers_all on public.suppliers
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists purchases_all on public.purchases;
create policy purchases_all on public.purchases
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists inventory_transactions_select on public.inventory_transactions;
create policy inventory_transactions_select on public.inventory_transactions
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists recipes_select on public.recipes;
create policy recipes_select on public.recipes
  for select to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[])
    )
  );

drop policy if exists recipes_write on public.recipes;
create policy recipes_write on public.recipes
  for all to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[])
    )
  )
  with check (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[])
    )
  );

create or replace function public.record_purchase(
  p_ingredient_id uuid,
  p_supplier_id uuid,
  p_quantity numeric,
  p_unit_cost numeric,
  p_purchase_date date,
  p_invoice_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant_id uuid;
  v_ingredient record;
  v_purchase_id uuid;
  v_total_cost numeric(12, 2);
begin
  v_restaurant_id := public.current_restaurant_id();
  if not public.is_active_staff(v_restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to record purchases';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be positive';
  end if;
  if p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Unit cost must not be negative';
  end if;

  select * into v_ingredient from public.inventory_ingredients
  where id = p_ingredient_id and restaurant_id = v_restaurant_id
  for update;
  if v_ingredient.id is null then
    raise exception 'Ingredient not found';
  end if;

  v_total_cost := round(p_quantity * p_unit_cost, 2);

  insert into public.purchases (
    restaurant_id, ingredient_id, supplier_id, quantity, unit_cost, total_cost,
    purchase_date, invoice_reference, recorded_by
  ) values (
    v_restaurant_id, p_ingredient_id, p_supplier_id, p_quantity, p_unit_cost, v_total_cost,
    p_purchase_date, p_invoice_reference, auth.uid()
  )
  returning id into v_purchase_id;

  insert into public.inventory_transactions (restaurant_id, ingredient_id, type, quantity_change, notes, created_by)
  values (v_restaurant_id, p_ingredient_id, 'PURCHASE', p_quantity, 'Purchase recorded', auth.uid());

  update public.inventory_ingredients
  set current_stock = current_stock + p_quantity
  where id = p_ingredient_id;

  perform public.write_audit_log(v_restaurant_id, auth.uid(), 'CREATE', 'purchase', v_purchase_id,
    jsonb_build_object('ingredient_id', p_ingredient_id, 'quantity', p_quantity));

  return v_purchase_id;
end;
$$;

grant execute on function public.record_purchase(uuid, uuid, numeric, numeric, date, text) to authenticated;

-- Expenses.

drop policy if exists expenses_all on public.expenses;
create policy expenses_all on public.expenses
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]));
