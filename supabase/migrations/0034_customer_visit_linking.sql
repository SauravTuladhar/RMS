-- ---------------------------------------------------------------------------
-- Customer loyalty / repeat-visit tracking, part 2: wire the existing order
-- and booking flows into public.customers (added in 0033_customers.sql).
--
-- submit_customer_order_request is the one function here that needs a new
-- client-facing parameter (the QR page's phone field). Postgres identifies a
-- function by name *and* full parameter type list, so `create or replace`
-- cannot add a trailing parameter -- it would create a second, overloaded
-- function instead of replacing the first, leaving both signatures callable
-- and ambiguous. So that one is dropped and recreated with its exact current
-- signature (confirmed in 0023_rename_waiter_and_frontdesk_roles.sql) plus
-- the new parameter, then re-granted. Every other function below keeps its
-- signature byte-identical to its last definition -- only the body changes,
-- so no drop or re-grant is needed.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- submit_customer_order_request: adds p_customer_phone, stored on the
-- request row. Does NOT touch customers yet -- a request can be rejected, so
-- a visit is only counted once an order actually exists for it (see
-- approve_customer_order_request below).
-- ---------------------------------------------------------------------------

drop function if exists public.submit_customer_order_request(uuid, text, text, integer, jsonb);

create function public.submit_customer_order_request(
  p_table_id uuid,
  p_qr_token text,
  p_customer_name text,
  p_customer_count integer,
  p_items jsonb,
  p_customer_phone text default null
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
    restaurant_id, table_id, customer_name, customer_count, items, customer_phone
  ) values (
    v_table.restaurant_id, p_table_id, p_customer_name, p_customer_count, p_items, nullif(trim(p_customer_phone), '')
  )
  returning id, request_token into v_request_id, v_request_token;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_table_id)
  select v_table.restaurant_id, r, 'CUSTOMER_ORDER_REQUEST', 'New self-order request',
         'Table ' || v_table.table_number || ' wants to order', p_table_id
  from unnest(array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) r;

  return jsonb_build_object('request_id', v_request_id, 'request_token', v_request_token);
end;
$$;

grant execute on function public.submit_customer_order_request(uuid, text, text, integer, jsonb, text) to anon;

-- ---------------------------------------------------------------------------
-- approve_customer_order_request: body-only change (signature unchanged).
-- Once the request resolves to an order (new or existing), link the visit if
-- a phone was captured. The `and customer_id is null` guard avoids
-- overwriting an order already linked to a different customer from an
-- earlier request on the same table.
-- ---------------------------------------------------------------------------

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
  v_customer_id uuid;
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

  if coalesce(trim(v_request.customer_phone), '') <> '' then
    v_customer_id := public.upsert_customer_visit(v_request.restaurant_id, v_request.customer_phone, v_request.customer_name);
    if v_customer_id is not null then
      update public.orders set customer_id = v_customer_id where id = v_order_id and customer_id is null;
    end if;
  end if;

  return v_order_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- create_room_booking: body-only change (signature already has p_guest_phone
-- / p_guest_name, nothing new needed there). Links the new booking to a
-- customer right after the insert.
-- ---------------------------------------------------------------------------

create or replace function public.create_room_booking(
  p_room_id uuid,
  p_check_in date,
  p_check_out date,
  p_guest_name text,
  p_guest_email text,
  p_guest_phone text,
  p_num_guests integer,
  p_special_requests text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room record;
  v_settings record;
  v_conflict boolean;
  v_nights integer;
  v_subtotal numeric(12, 2);
  v_tax_amount numeric(12, 2);
  v_total numeric(12, 2);
  v_booking_id uuid;
  v_booking_reference text;
  v_customer_id uuid;
begin
  perform public.enforce_rate_limit('create_room_booking', p_room_id::text, 10, 300);

  if p_check_in < current_date then
    raise exception 'Check-in date cannot be in the past';
  end if;
  if p_check_out <= p_check_in then
    raise exception 'Check-out must be after check-in';
  end if;
  if coalesce(trim(p_guest_name), '') = '' then
    raise exception 'Guest name is required';
  end if;
  if coalesce(trim(p_guest_phone), '') = '' then
    raise exception 'Guest phone is required';
  end if;
  if p_num_guests is null or p_num_guests <= 0 then
    raise exception 'Number of guests must be positive';
  end if;

  select * into v_room from public.rooms where id = p_room_id and is_active for update;
  if v_room.id is null then
    raise exception 'Room not found';
  end if;
  if p_num_guests > v_room.max_guests then
    raise exception 'This room sleeps at most %', v_room.max_guests;
  end if;

  select exists(
    select 1 from public.room_bookings
    where room_id = p_room_id
      and status <> 'CANCELLED'
      and daterange(check_in, check_out) && daterange(p_check_in, p_check_out)
  ) into v_conflict;
  if v_conflict then
    raise exception 'Room is not available for the selected dates';
  end if;

  select * into v_settings from public.restaurant_settings where restaurant_id = v_room.restaurant_id;

  v_nights := p_check_out - p_check_in;
  v_subtotal := v_room.nightly_rate * v_nights;
  v_tax_amount := round(v_subtotal * coalesce(v_settings.tax_percent, 0) / 100, 2);
  v_total := v_subtotal + v_tax_amount;

  v_customer_id := public.upsert_customer_visit(v_room.restaurant_id, p_guest_phone, p_guest_name);

  insert into public.room_bookings (
    restaurant_id, room_id, guest_name, guest_email, guest_phone, num_guests,
    check_in, check_out, nightly_rate_snapshot, subtotal, tax_percent_snapshot,
    tax_amount, total_amount, special_requests, source, customer_id
  ) values (
    v_room.restaurant_id, p_room_id, trim(p_guest_name), nullif(trim(p_guest_email), ''), trim(p_guest_phone), p_num_guests,
    p_check_in, p_check_out, v_room.nightly_rate, v_subtotal, coalesce(v_settings.tax_percent, 0),
    v_tax_amount, v_total, nullif(trim(p_special_requests), ''), 'WEBSITE', v_customer_id
  )
  returning id, booking_reference into v_booking_id, v_booking_reference;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_booking_id)
  select v_room.restaurant_id, r, 'NEW_BOOKING', 'New booking request: ' || v_room.name,
         v_booking_reference || ' · ' || to_char(p_check_in, 'Mon DD') || ' - ' || to_char(p_check_out, 'Mon DD'),
         v_booking_id
  from unnest(array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]) r;

  return jsonb_build_object(
    'booking_id', v_booking_id,
    'booking_reference', v_booking_reference,
    'nights', v_nights,
    'subtotal', v_subtotal,
    'tax_amount', v_tax_amount,
    'total_amount', v_total
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- record_payment: body-only change. Once a payment is recorded, credit it to
-- the order's linked customer (if any) via add_customer_spend.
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
  v_customer_id uuid;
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

  select customer_id into v_customer_id from public.orders where id = v_invoice.order_id;
  perform public.add_customer_spend(v_customer_id, p_amount);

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

-- ---------------------------------------------------------------------------
-- record_room_booking_payment: body-only change, same pattern as
-- record_payment above but against the booking's own customer_id.
-- ---------------------------------------------------------------------------

create or replace function public.record_room_booking_payment(
  p_booking_id uuid,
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
  v_booking record;
  v_existing_payment_id uuid;
  v_payment_id uuid;
  v_total_paid numeric(12, 2);
begin
  select * into v_booking from public.room_bookings where id = p_booking_id for update;
  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;
  if not public.is_active_staff(v_booking.restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized to record payments';
  end if;
  if v_booking.payment_status = 'PAID' then
    raise exception 'Booking is already fully paid';
  end if;
  if p_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_payment_id from public.room_booking_payments
    where booking_id = p_booking_id and create_idempotency_key = p_idempotency_key;
    if v_existing_payment_id is not null then
      return v_existing_payment_id;
    end if;
  end if;

  select coalesce(sum(amount), 0) into v_total_paid from public.room_booking_payments where booking_id = p_booking_id;
  if v_total_paid + p_amount > v_booking.total_amount then
    raise exception 'Payment of % would exceed the booking total of %', p_amount, v_booking.total_amount;
  end if;

  insert into public.room_booking_payments (restaurant_id, booking_id, amount, method, reference_number, notes, received_by, create_idempotency_key)
  values (v_booking.restaurant_id, p_booking_id, p_amount, p_method, p_reference_number, p_notes, auth.uid(), p_idempotency_key)
  returning id into v_payment_id;

  v_total_paid := v_total_paid + p_amount;

  perform public.add_customer_spend(v_booking.customer_id, p_amount);

  update public.room_bookings
  set payment_status = case
    when v_total_paid >= total_amount then 'PAID'::public.payment_status
    else 'PARTIALLY_PAID'::public.payment_status
  end
  where id = p_booking_id;

  perform public.write_audit_log(v_booking.restaurant_id, auth.uid(), 'RECORD_BOOKING_PAYMENT', 'room_booking', p_booking_id,
    jsonb_build_object('amount', p_amount, 'method', p_method));

  return v_payment_id;
end;
$$;
