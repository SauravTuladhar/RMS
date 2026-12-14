-- ---------------------------------------------------------------------------
-- Rename the WAITER role to SERVICE and the FRONTDESK role to RESTRODESK.
--
-- ALTER TYPE ... RENAME VALUE only renames the catalog label (existing rows
-- in profiles.role etc. flip automatically, no data migration needed) --
-- unlike ADD VALUE, it has no same-transaction restriction, so it's safe to
-- use immediately below. But every function/policy body with a literal
-- 'WAITER'/'FRONTDESK' string cast to app_role must be reissued with the new
-- literal, or it throws "invalid input value for enum app_role" the moment
-- it runs. Every one of the 17 functions and 13 policies below is a verbatim
-- copy of its current, latest-applied-in-production definition (traced
-- across 0001/0008-0020) with only 'WAITER'->'SERVICE' and
-- 'FRONTDESK'->'RESTRODESK' substituted in string literals -- nothing else
-- changed. Internal identifiers that merely contain the words "waiter"/
-- "frontdesk" (column names orders.waiter_id/waiter_name_snapshot, the
-- index orders_waiter_id_idx, the policy name
-- profiles_select_same_restaurant_frontdesk, plpgsql variables like
-- v_waiter_name) are intentionally left unchanged -- they're never rendered
-- to any user, and touching them would be pure, high-risk churn.
-- ---------------------------------------------------------------------------

alter type public.app_role rename value 'WAITER' to 'SERVICE';
alter type public.app_role rename value 'FRONTDESK' to 'RESTRODESK';

-- ---------------------------------------------------------------------------
-- Functions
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
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to modify this order';
  end if;
  if v_order.order_status in ('BILL_REQUESTED', 'COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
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
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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

create or replace function public.approve_customer_order_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
  v_existing_order_id uuid;
  v_order_id uuid;
begin
  select * into v_request from public.customer_order_requests where id = p_request_id for update;
  if v_request.id is null then
    raise exception 'Request not found';
  end if;
  if not public.is_active_staff(v_request.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_request.status <> 'PENDING' then
    raise exception 'Request is already %', v_request.status;
  end if;

  select id into v_existing_order_id from public.orders
  where table_id = v_request.table_id
    and order_status in ('OPEN', 'IN_PROGRESS', 'READY', 'SERVED', 'BILL_REQUESTED')
  order by created_at desc
  limit 1;

  if v_existing_order_id is not null then
    perform public.add_order_batch(v_existing_order_id, v_request.items);
    v_order_id := v_existing_order_id;
  else
    v_order_id := public.create_order_with_items(
      v_request.table_id, v_request.customer_name, v_request.customer_count, 'DINE_IN'::public.order_type, v_request.items
    );
  end if;

  update public.customer_order_requests
  set status = 'APPROVED', order_id = v_order_id, reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request_id;

  return v_order_id;
end;
$$;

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
  if not public.is_active_staff(v_table.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;

  select count(*) into v_open_order_count from public.orders
  where table_id = p_table_id and order_status not in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF');

  if v_open_order_count > 0 then
    raise exception 'Table has % unsettled order(s); cannot close', v_open_order_count;
  end if;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null, reserved_until = null, updated_at = now()
  where id = p_table_id;
end;
$$;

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
  if not public.is_active_staff(v_restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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
    if v_table.status not in ('AVAILABLE', 'RESERVED') then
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

create or replace function public.hold_order_and_release_table(
  p_order_id uuid,
  p_minutes integer default 60,
  p_note text default null
)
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
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.table_id is null then
    raise exception 'Only dine-in orders can be held';
  end if;
  if v_order.order_status not in ('SERVED', 'BILL_REQUESTED') then
    raise exception 'Order must be served or have a bill requested before it can be held (currently %)', v_order.order_status;
  end if;
  if p_minutes is null or p_minutes <= 0 then
    raise exception 'Hold duration must be a positive number of minutes';
  end if;

  update public.orders
  set held_until = now() + (p_minutes || ' minutes')::interval,
      held_note = p_note,
      held_at = now(),
      held_table_id = v_order.table_id
  where id = p_order_id;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = v_order.table_id;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'HOLD', 'order', p_order_id,
    jsonb_build_object('minutes', p_minutes, 'note', p_note));
end;
$$;

create or replace function public.merge_tables(p_primary_order_id uuid, p_secondary_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_primary record;
  v_secondary record;
begin
  if p_primary_order_id = p_secondary_order_id then
    raise exception 'Cannot merge an order into itself';
  end if;

  select * into v_primary from public.orders where id = p_primary_order_id for update;
  select * into v_secondary from public.orders where id = p_secondary_order_id for update;
  if v_primary.id is null or v_secondary.id is null then
    raise exception 'Order not found';
  end if;
  if v_primary.restaurant_id <> v_secondary.restaurant_id then
    raise exception 'Orders belong to different restaurants';
  end if;
  if not public.is_active_staff(v_primary.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_primary.order_type <> 'DINE_IN' or v_secondary.order_type <> 'DINE_IN' then
    raise exception 'Only dine-in orders can be merged';
  end if;
  if v_primary.table_id is null or v_secondary.table_id is null or v_primary.table_id = v_secondary.table_id then
    raise exception 'Orders must be on two different tables';
  end if;
  if v_primary.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Primary order is already %', v_primary.order_status;
  end if;
  if v_secondary.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Secondary order is already %', v_secondary.order_status;
  end if;

  with offset_calc as (
    select coalesce(max(batch_number), 0) as max_bn
    from public.order_batches where order_id = p_primary_order_id
  )
  update public.order_batches ob
  set order_id = p_primary_order_id,
      batch_number = ob.batch_number + offset_calc.max_bn
  from offset_calc
  where ob.order_id = p_secondary_order_id;

  update public.order_items
  set order_id = p_primary_order_id
  where order_id = p_secondary_order_id;

  update public.orders
  set order_status = 'CANCELLED',
      cancellation_reason = 'Merged into order ' || v_primary.order_number,
      closed_at = now()
  where id = p_secondary_order_id;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = v_secondary.table_id;

  perform public.recompute_order_totals(p_primary_order_id);
  perform public.recompute_order_status(p_primary_order_id);

  perform public.write_audit_log(v_primary.restaurant_id, auth.uid(), 'MERGE', 'order', p_primary_order_id,
    jsonb_build_object('secondary_order_id', p_secondary_order_id));
end;
$$;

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
  if not public.is_active_staff(v_payment.restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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
  if not public.is_active_staff(v_invoice.restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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
  if not public.is_active_staff(v_restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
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

create or replace function public.reject_customer_order_request(p_request_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
begin
  select * into v_request from public.customer_order_requests where id = p_request_id for update;
  if v_request.id is null then
    raise exception 'Request not found';
  end if;
  if not public.is_active_staff(v_request.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_request.status <> 'PENDING' then
    raise exception 'Request is already %', v_request.status;
  end if;

  update public.customer_order_requests
  set status = 'REJECTED', rejection_reason = p_reason, reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request_id;
end;
$$;

create or replace function public.request_bill(p_order_id uuid)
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
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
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
  from unnest(array['OWNER', 'ADMIN', 'RESTRODESK']::public.app_role[]) r;
end;
$$;

create or replace function public.resume_held_order(
  p_order_id uuid,
  p_table_id uuid,
  p_customer_count integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_table record;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.held_until is null then
    raise exception 'Order is not currently held';
  end if;

  select * into v_table from public.restaurant_tables
  where id = p_table_id and restaurant_id = v_order.restaurant_id
  for update;
  if v_table.id is null then
    raise exception 'Table not found';
  end if;
  if v_table.status <> 'AVAILABLE' then
    raise exception 'Table % is not available (status %)', v_table.table_number, v_table.status;
  end if;

  update public.orders
  set table_id = p_table_id,
      customer_count = coalesce(p_customer_count, customer_count),
      held_until = null,
      held_note = null,
      held_at = null,
      held_table_id = null
  where id = p_order_id;

  update public.restaurant_tables
  set status = 'OCCUPIED', current_customer_count = coalesce(p_customer_count, v_order.customer_count)
  where id = p_table_id;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'RESUME_HOLD', 'order', p_order_id,
    jsonb_build_object('table_id', p_table_id));
end;
$$;

create or replace function public.submit_customer_order_request(
  p_table_id uuid,
  p_qr_token text,
  p_customer_name text,
  p_customer_count integer,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table record;
  v_request_id uuid;
  v_request_token text;
begin
  perform public.enforce_rate_limit('submit_customer_order_request', p_table_id::text, 10, 300);

  select * into v_table from public.restaurant_tables where id = p_table_id;
  if v_table.id is null or v_table.is_archived or v_table.qr_token is distinct from p_qr_token then
    raise exception 'Invalid table or QR code';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'An order must contain at least one item';
  end if;

  insert into public.customer_order_requests (
    restaurant_id, table_id, customer_name, customer_count, items
  ) values (
    v_table.restaurant_id, p_table_id, p_customer_name, p_customer_count, p_items
  )
  returning id, request_token into v_request_id, v_request_token;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_table_id)
  select v_table.restaurant_id, r, 'CUSTOMER_ORDER_REQUEST', 'New self-order request',
         'Table ' || v_table.table_number || ' wants to order', p_table_id
  from unnest(array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) r;

  return jsonb_build_object('request_id', v_request_id, 'request_token', v_request_token);
end;
$$;

create or replace function public.transfer_order_table(
  p_order_id uuid,
  p_to_table_id uuid,
  p_customer_count integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_to_table record;
  v_from_table_id uuid;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Cannot transfer a % order', v_order.order_status;
  end if;
  v_from_table_id := v_order.table_id;
  if v_from_table_id is null then
    raise exception 'Only dine-in orders can be transferred between tables';
  end if;
  if p_to_table_id = v_from_table_id then
    raise exception 'Order is already on that table';
  end if;

  select * into v_to_table from public.restaurant_tables
  where id = p_to_table_id and restaurant_id = v_order.restaurant_id
  for update;
  if v_to_table.id is null then
    raise exception 'Table not found';
  end if;
  if v_to_table.status <> 'AVAILABLE' then
    raise exception 'Table % is not available (status %)', v_to_table.table_number, v_to_table.status;
  end if;

  update public.orders set table_id = p_to_table_id where id = p_order_id;

  update public.restaurant_tables
  set status = 'OCCUPIED', current_customer_count = coalesce(p_customer_count, v_order.customer_count)
  where id = p_to_table_id;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = v_from_table_id;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'TRANSFER_TABLE', 'order', p_order_id,
    jsonb_build_object('from_table_id', v_from_table_id, 'to_table_id', p_to_table_id));
end;
$$;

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
  v_new_order_status public.order_status;
begin
  select * into v_item from public.order_items where id = p_order_item_id;
  if v_item.id is null then
    raise exception 'Order item not found';
  end if;
  select * into v_order from public.orders where id = v_item.order_id;

  v_role := public.current_role();
  if not public.is_active_staff(v_item.restaurant_id, array['CHEF', 'SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Cannot change items on a % order', v_order.order_status;
  end if;

  if v_role in ('OWNER', 'ADMIN') then
    v_allowed := true;
  elsif v_role = 'CHEF' then
    v_allowed := (v_item.status, p_new_status) in (
      ('NEW', 'ACCEPTED'), ('ACCEPTED', 'PREPARING'), ('PREPARING', 'READY'),
      ('NEW', 'CANCELLED'), ('ACCEPTED', 'CANCELLED'), ('PREPARING', 'CANCELLED')
    );
  elsif v_role in ('SERVICE', 'RESTRODESK') then
    v_allowed := (v_item.status, p_new_status) = ('READY', 'SERVED');
  end if;

  if not v_allowed then
    raise exception 'Cannot transition item from % to % as %', v_item.status, p_new_status, v_role;
  end if;

  update public.order_items set status = p_new_status where id = p_order_item_id;
  perform public.recompute_order_status(v_item.order_id);

  if p_new_status = 'READY' then
    if v_order.waiter_id is not null then
      insert into public.notifications (restaurant_id, recipient_id, type, title, body, related_order_id, related_table_id)
      values (
        v_item.restaurant_id, v_order.waiter_id, 'ORDER_READY',
        v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id
      );
    else
      insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
      values
        (v_item.restaurant_id, 'SERVICE', 'ORDER_READY',
         v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id);
    end if;

    -- RestroDesk should always know an item is ready, assigned service staff or not.
    insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
    values
      (v_item.restaurant_id, 'RESTRODESK', 'ORDER_READY',
       v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id);
  end if;

  if p_new_status = 'SERVED' and v_order.order_status <> 'SERVED' then
    select order_status into v_new_order_status from public.orders where id = v_item.order_id;
    if v_new_order_status = 'SERVED' then
      insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
      values
        (v_item.restaurant_id, 'RESTRODESK', 'ORDER_SERVED',
         'Order ' || v_order.order_number || ' fully served', 'Table ' || coalesce((select table_number from public.restaurant_tables where id = v_order.table_id), '-'),
         v_order.id, v_order.table_id);
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS policies (drop + recreate -- no "create or replace policy" before PG 17)
-- ---------------------------------------------------------------------------

drop policy if exists customer_order_requests_select on public.customer_order_requests;
create policy customer_order_requests_select on public.customer_order_requests
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists discounts_select on public.discounts;
create policy discounts_select on public.discounts
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists discounts_write on public.discounts;
create policy discounts_write on public.discounts
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists expenses_all on public.expenses;
create policy expenses_all on public.expenses
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists inventory_ingredients_all on public.inventory_ingredients;
create policy inventory_ingredients_all on public.inventory_ingredients
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists inventory_transactions_select on public.inventory_transactions;
create policy inventory_transactions_select on public.inventory_transactions
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists invoice_items_all on public.invoice_items;
create policy invoice_items_all on public.invoice_items
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists invoices_all on public.invoices;
create policy invoices_all on public.invoices
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists payment_refunds_all on public.payment_refunds;
create policy payment_refunds_all on public.payment_refunds
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists payments_all on public.payments;
create policy payments_all on public.payments
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists profiles_select_same_restaurant_frontdesk on public.profiles;
create policy profiles_select_same_restaurant_frontdesk on public.profiles
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK']::public.app_role[]));

drop policy if exists purchases_all on public.purchases;
create policy purchases_all on public.purchases
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

drop policy if exists recipes_select on public.recipes;
create policy recipes_select on public.recipes
  for select to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[])
    )
  );

drop policy if exists recipes_write on public.recipes;
create policy recipes_write on public.recipes
  for all to authenticated
  using (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[])
    )
  )
  with check (
    exists (
      select 1 from public.menu_items mi
      where mi.id = recipes.menu_item_id
        and public.is_active_staff(mi.restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[])
    )
  );

drop policy if exists suppliers_all on public.suppliers;
create policy suppliers_all on public.suppliers
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));
