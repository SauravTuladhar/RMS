-- ---------------------------------------------------------------------------
-- Payment gateway integration (eSewa / Khalti, bank transfer needs no schema):
-- lets a guest pay a hotel booking or a restaurant QR self-order's invoice
-- online instead of only in person. The `payment_method` enum already has
-- ESEWA/KHALTI/BANK_TRANSFER/CASH/CARD/OTHER (0001) -- no enum change needed
-- there.
--
-- Shape: a new `..._payment_intents` table per domain (hotel/restaurant)
-- records "a gateway checkout was started" before the guest ever leaves this
-- site, keyed by a server-generated `merchant_txn_id` the gateway echoes back
-- on redirect. Two new RPCs are reachable *only* by the `service_role` --
-- they are called from a yet-to-be-written Edge Function per domain
-- (`gateway-payment-initiate` / `gateway-payment-callback`, or similar) that
-- holds the service-role key and talks to eSewa/Khalti server-to-server,
-- never from the browser client directly:
--
--   create_gateway_payment_intent(...)         -- Edge Function calls this to
--                                                  start a checkout and get a
--                                                  merchant_txn_id to build
--                                                  the gateway redirect URL.
--   verify_and_record_gateway_payment(...)     -- Edge Function calls this
--                                                  after verifying the
--                                                  gateway's callback/receipt
--                                                  server-to-server, to
--                                                  actually record the
--                                                  payment (or mark it
--                                                  failed).
--
-- These are the financial trust boundary for gateway payments: only a
-- service-role-held secret can reach them, so (unlike every other
-- SECURITY DEFINER RPC in this schema, which re-derives the caller's role via
-- is_active_staff) the REVOKE/GRANT itself is the authorization check -- this
-- is a new pattern in this schema (no prior migration grants to
-- service_role specifically), used here because the caller is a trusted
-- Edge Function, not a signed-in staff member or anon browser session.
--
-- Two small additions wire the restaurant QR-ordering side up for anonymous,
-- post-bill payment, mirroring the existing request_token/booking_reference
-- "ownership key" pattern already used for anon polling in this schema:
--   - orders.customer_payment_token (minted by get_customer_order_request_status
--     once an order reaches BILL_REQUESTED/COMPLETED) is the customer
--     browser's proof that it's allowed to pay *this* order.
--   - get_order_bill_for_payment(p_order_id, p_payment_token) is the new
--     anon, rate-limited read the payment page uses to show the current
--     balance before/while paying.
-- ---------------------------------------------------------------------------

create type public.gateway_payment_intent_status as enum ('INITIATED', 'VERIFIED', 'FAILED', 'EXPIRED');

-- ---------------------------------------------------------------------------
-- Schema additions
-- ---------------------------------------------------------------------------

alter table public.room_booking_payments add column gateway_transaction_id text;

create unique index room_booking_payments_gateway_txn_id_key
  on public.room_booking_payments (restaurant_id, gateway_transaction_id)
  where gateway_transaction_id is not null;

alter table public.payments add column gateway_transaction_id text;

create unique index payments_gateway_txn_id_key
  on public.payments (restaurant_id, gateway_transaction_id)
  where gateway_transaction_id is not null;

-- The customer QR-order browser's "credential" to pay its own order's
-- invoice online, minted once that order reaches BILL_REQUESTED/COMPLETED
-- (see get_customer_order_request_status below) -- the restaurant-side
-- equivalent of room_bookings.guest_phone/booking_reference.
alter table public.orders add column customer_payment_token text;

create unique index orders_customer_payment_token_key
  on public.orders (customer_payment_token)
  where customer_payment_token is not null;

create table public.room_booking_payment_intents (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  booking_id uuid not null references public.room_bookings (id) on delete cascade,
  gateway public.payment_method not null check (gateway in ('ESEWA', 'KHALTI')),
  amount numeric(12, 2) not null check (amount > 0),
  status public.gateway_payment_intent_status not null default 'INITIATED',
  merchant_txn_id text not null unique,
  gateway_transaction_id text,
  failure_reason text,
  created_booking_payment_id uuid references public.room_booking_payments (id) on delete set null,
  initiated_at timestamptz not null default now(),
  verified_at timestamptz
);

create index room_booking_payment_intents_booking_id_idx on public.room_booking_payment_intents (booking_id);
create index room_booking_payment_intents_restaurant_id_idx on public.room_booking_payment_intents (restaurant_id);

alter table public.room_booking_payment_intents enable row level security;

-- Staff can review intents (e.g. to debug a stuck checkout), but never
-- insert/update/delete directly -- every write goes through
-- verify_and_record_gateway_payment(), service_role only, same "no table
-- policy covers writes" rule as audit_logs/customer_order_requests.
create policy room_booking_payment_intents_select on public.room_booking_payment_intents
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]));

create table public.order_payment_intents (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  gateway public.payment_method not null check (gateway in ('ESEWA', 'KHALTI')),
  amount numeric(12, 2) not null check (amount > 0),
  status public.gateway_payment_intent_status not null default 'INITIATED',
  merchant_txn_id text not null unique,
  gateway_transaction_id text,
  failure_reason text,
  created_payment_id uuid references public.payments (id) on delete set null,
  initiated_at timestamptz not null default now(),
  verified_at timestamptz
);

create index order_payment_intents_order_id_idx on public.order_payment_intents (order_id);
create index order_payment_intents_restaurant_id_idx on public.order_payment_intents (restaurant_id);

alter table public.order_payment_intents enable row level security;

create policy order_payment_intents_select on public.order_payment_intents
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- create_gateway_payment_intent: service_role only (called from an Edge
-- Function that's about to build the eSewa/Khalti redirect URL). Note the
-- parameter order below isn't the literal order the originating spec listed
-- it in (p_domain, p_booking_id default, p_order_id default, p_ownership_key,
-- p_gateway, p_amount default) -- Postgres rejects a non-default parameter
-- following a defaulted one at CREATE FUNCTION time (the same constraint
-- documented for create_restaurant_and_admin in 0035), so the three
-- non-default parameters (p_domain, p_ownership_key, p_gateway) are declared
-- first and the three defaulted ones (p_booking_id, p_order_id, p_amount)
-- last. This is invisible to the caller: the Edge Function dispatches via
-- named parameters (supabase.rpc(name, { ...namedParams })), same as every
-- other reordered signature in this schema.
--
-- p_amount is accepted but never trusted -- the real amount charged is always
-- recomputed server-side from the booking's/invoice's current balance.
-- ---------------------------------------------------------------------------

create or replace function public.create_gateway_payment_intent(
  p_domain text,
  p_ownership_key text,
  p_gateway public.payment_method,
  p_booking_id uuid default null,
  p_order_id uuid default null,
  p_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
  v_order record;
  v_invoice record;
  v_total_paid numeric(12, 2);
  v_amount numeric(12, 2);
  v_intent_id uuid;
  v_merchant_txn_id text;
begin
  if p_gateway not in ('ESEWA', 'KHALTI') then
    raise exception 'Unsupported payment gateway';
  end if;
  if p_domain not in ('hotel_booking', 'restaurant_order') then
    raise exception 'Unsupported payment domain';
  end if;

  if p_domain = 'hotel_booking' then
    select * into v_booking from public.room_bookings where id = p_booking_id for update;
    if v_booking.id is null or p_ownership_key is distinct from v_booking.guest_phone then
      raise exception 'Booking not found or phone does not match';
    end if;
    if v_booking.payment_status = 'PAID' then
      raise exception 'Booking is already fully paid';
    end if;

    select coalesce(sum(amount), 0) into v_total_paid from public.room_booking_payments where booking_id = v_booking.id;
    v_amount := v_booking.total_amount - v_total_paid;
    if v_amount <= 0 then
      raise exception 'Booking is already fully paid';
    end if;

    v_merchant_txn_id := encode(extensions.gen_random_bytes(16), 'hex');

    insert into public.room_booking_payment_intents (restaurant_id, booking_id, gateway, amount, merchant_txn_id)
    values (v_booking.restaurant_id, v_booking.id, p_gateway, v_amount, v_merchant_txn_id)
    returning id into v_intent_id;

    perform public.write_audit_log(v_booking.restaurant_id, auth.uid(), 'GATEWAY_PAYMENT_INITIATED', 'room_booking', v_booking.id,
      jsonb_build_object('intent_id', v_intent_id, 'gateway', p_gateway, 'amount', v_amount));

    return jsonb_build_object(
      'intent_id', v_intent_id,
      'merchant_txn_id', v_merchant_txn_id,
      'gateway', p_gateway,
      'amount', v_amount,
      'restaurant_id', v_booking.restaurant_id
    );
  else
    select * into v_order from public.orders where id = p_order_id for update;
    if v_order.id is null or v_order.customer_payment_token is null or v_order.customer_payment_token != p_ownership_key then
      raise exception 'Order not found or payment token does not match';
    end if;

    select * into v_invoice from public.invoices where order_id = v_order.id;
    if v_invoice.id is null then
      raise exception 'No invoice yet for this order';
    end if;
    if v_invoice.payment_status = 'PAID' then
      raise exception 'Invoice is already fully paid';
    end if;

    select coalesce(sum(amount), 0) into v_total_paid from public.payments where invoice_id = v_invoice.id;
    v_amount := v_invoice.total_amount - v_total_paid;
    if v_amount <= 0 then
      raise exception 'Invoice is already fully paid';
    end if;

    v_merchant_txn_id := encode(extensions.gen_random_bytes(16), 'hex');

    insert into public.order_payment_intents (restaurant_id, order_id, gateway, amount, merchant_txn_id)
    values (v_order.restaurant_id, v_order.id, p_gateway, v_amount, v_merchant_txn_id)
    returning id into v_intent_id;

    perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'GATEWAY_PAYMENT_INITIATED', 'order', v_order.id,
      jsonb_build_object('intent_id', v_intent_id, 'gateway', p_gateway, 'amount', v_amount));

    return jsonb_build_object(
      'intent_id', v_intent_id,
      'merchant_txn_id', v_merchant_txn_id,
      'gateway', p_gateway,
      'amount', v_amount,
      'restaurant_id', v_order.restaurant_id
    );
  end if;
end;
$$;

revoke execute on function public.create_gateway_payment_intent(text, text, public.payment_method, uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.create_gateway_payment_intent(text, text, public.payment_method, uuid, uuid, numeric) to service_role;

-- ---------------------------------------------------------------------------
-- verify_and_record_gateway_payment: service_role only (called from an Edge
-- Function only after it has independently verified the gateway's
-- callback/receipt server-to-server -- p_gateway_status is what that Edge
-- Function concluded, not a raw passthrough of anything the browser sent).
--
-- Idempotency mirrors record_payment's own "look the prior write up and
-- short-circuit" shape, just keyed by the intent id (locked FOR UPDATE)
-- instead of a separate idempotency column -- p_intent_id is then passed
-- straight through as create_idempotency_key on the real payment insert, so
-- a retried callback for an already-VERIFIED intent can never double-pay.
-- ---------------------------------------------------------------------------

create or replace function public.verify_and_record_gateway_payment(
  p_domain text,
  p_intent_id uuid,
  p_gateway_status text,
  p_gateway_transaction_id text default null,
  p_failure_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking_intent record;
  v_order_intent record;
  v_booking record;
  v_order record;
  v_invoice record;
  v_total_paid numeric(12, 2);
  v_amount numeric(12, 2);
  v_payment_id uuid;
  v_customer_id uuid;
begin
  if p_domain not in ('hotel_booking', 'restaurant_order') then
    raise exception 'Unsupported payment domain';
  end if;
  if p_gateway_status not in ('SUCCESS', 'FAILED') then
    raise exception 'Unsupported gateway status';
  end if;

  if p_domain = 'hotel_booking' then
    select * into v_booking_intent from public.room_booking_payment_intents where id = p_intent_id for update;
    if v_booking_intent.id is null then
      raise exception 'Payment intent not found';
    end if;

    -- Idempotency short-circuit: already verified, return the prior result.
    if v_booking_intent.status = 'VERIFIED' then
      return jsonb_build_object('success', true, 'payment_id', v_booking_intent.created_booking_payment_id);
    end if;

    if p_gateway_status = 'FAILED' then
      update public.room_booking_payment_intents
      set status = 'FAILED', failure_reason = p_failure_reason
      where id = p_intent_id;

      perform public.write_audit_log(v_booking_intent.restaurant_id, auth.uid(), 'GATEWAY_PAYMENT_FAILED', 'room_booking', v_booking_intent.booking_id,
        jsonb_build_object('intent_id', p_intent_id, 'failure_reason', p_failure_reason));

      return jsonb_build_object('success', false);
    end if;

    -- SUCCESS: re-derive the booking fresh and re-sum its payments --
    -- never trust the intent's stored amount alone, the booking may have
    -- changed since the intent was created.
    select * into v_booking from public.room_bookings where id = v_booking_intent.booking_id for update;
    if v_booking.id is null then
      raise exception 'Booking not found';
    end if;
    if v_booking.payment_status = 'PAID' then
      raise exception 'Booking is already fully paid';
    end if;

    v_amount := v_booking_intent.amount;
    select coalesce(sum(amount), 0) into v_total_paid from public.room_booking_payments where booking_id = v_booking.id;
    if v_total_paid + v_amount > v_booking.total_amount then
      raise exception 'Payment of % would exceed the booking total of %', v_amount, v_booking.total_amount;
    end if;

    insert into public.room_booking_payments (
      restaurant_id, booking_id, amount, method, reference_number, notes, received_by, create_idempotency_key, gateway_transaction_id
    ) values (
      v_booking.restaurant_id, v_booking.id, v_amount, v_booking_intent.gateway, p_gateway_transaction_id, null, null, p_intent_id, p_gateway_transaction_id
    )
    returning id into v_payment_id;

    v_total_paid := v_total_paid + v_amount;

    perform public.add_customer_spend(v_booking.customer_id, v_amount);

    update public.room_bookings
    set payment_status = case
      when v_total_paid >= total_amount then 'PAID'::public.payment_status
      else 'PARTIALLY_PAID'::public.payment_status
    end
    where id = v_booking.id;

    update public.room_booking_payment_intents
    set status = 'VERIFIED', verified_at = now(), gateway_transaction_id = p_gateway_transaction_id, created_booking_payment_id = v_payment_id
    where id = p_intent_id;

    perform public.write_audit_log(v_booking.restaurant_id, auth.uid(), 'GATEWAY_PAYMENT_VERIFIED', 'room_booking', v_booking.id,
      jsonb_build_object('intent_id', p_intent_id, 'payment_id', v_payment_id, 'amount', v_amount));

    return jsonb_build_object('success', true, 'payment_id', v_payment_id);
  else
    select * into v_order_intent from public.order_payment_intents where id = p_intent_id for update;
    if v_order_intent.id is null then
      raise exception 'Payment intent not found';
    end if;

    if v_order_intent.status = 'VERIFIED' then
      return jsonb_build_object('success', true, 'payment_id', v_order_intent.created_payment_id);
    end if;

    if p_gateway_status = 'FAILED' then
      update public.order_payment_intents
      set status = 'FAILED', failure_reason = p_failure_reason
      where id = p_intent_id;

      perform public.write_audit_log(v_order_intent.restaurant_id, auth.uid(), 'GATEWAY_PAYMENT_FAILED', 'order', v_order_intent.order_id,
        jsonb_build_object('intent_id', p_intent_id, 'failure_reason', p_failure_reason));

      return jsonb_build_object('success', false);
    end if;

    -- SUCCESS: from here down this duplicates record_payment's current
    -- (0034) body after its own payment insert -- invoice/order status
    -- flip, inventory deduction, customer-spend credit, and the
    -- PAYMENT_RECORDED notification -- just keyed by the intent id instead
    -- of a client-supplied idempotency key, and re-deriving order/invoice
    -- fresh rather than trusting the intent's stored amount.
    select * into v_order from public.orders where id = v_order_intent.order_id for update;
    if v_order.id is null then
      raise exception 'Order not found';
    end if;

    select * into v_invoice from public.invoices where order_id = v_order.id for update;
    if v_invoice.id is null then
      raise exception 'No invoice yet for this order';
    end if;
    if v_invoice.payment_status = 'PAID' then
      raise exception 'Invoice is already fully paid';
    end if;

    v_amount := v_order_intent.amount;
    select coalesce(sum(amount), 0) into v_total_paid from public.payments where invoice_id = v_invoice.id;
    if v_total_paid + v_amount > v_invoice.total_amount then
      raise exception 'Payment of % would exceed the invoice total of %', v_amount, v_invoice.total_amount;
    end if;

    insert into public.payments (
      restaurant_id, invoice_id, amount, method, reference_number, notes, received_by, create_idempotency_key, gateway_transaction_id
    ) values (
      v_invoice.restaurant_id, v_invoice.id, v_amount, v_order_intent.gateway, p_gateway_transaction_id, null, null, p_intent_id, p_gateway_transaction_id
    )
    returning id into v_payment_id;

    v_total_paid := v_total_paid + v_amount;

    update public.invoices
    set payment_status = case
      when v_total_paid >= total_amount then 'PAID'::public.payment_status
      else 'PARTIALLY_PAID'::public.payment_status
    end
    where id = v_invoice.id;

    select customer_id into v_customer_id from public.orders where id = v_invoice.order_id;
    perform public.add_customer_spend(v_customer_id, v_amount);

    if v_total_paid >= v_invoice.total_amount then
      update public.orders
      set order_status = 'COMPLETED', closed_at = now()
      where id = v_invoice.order_id;

      perform public.deduct_inventory_for_order(v_invoice.order_id);

      insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id)
      select v_invoice.restaurant_id, r, 'PAYMENT_RECORDED', 'Invoice ' || v_invoice.invoice_number || ' paid in full', null, v_invoice.order_id
      from unnest(array['OWNER', 'ADMIN']::public.app_role[]) r;
    end if;

    update public.order_payment_intents
    set status = 'VERIFIED', verified_at = now(), gateway_transaction_id = p_gateway_transaction_id, created_payment_id = v_payment_id
    where id = p_intent_id;

    perform public.write_audit_log(v_invoice.restaurant_id, auth.uid(), 'GATEWAY_PAYMENT_VERIFIED', 'order', v_order.id,
      jsonb_build_object('intent_id', p_intent_id, 'payment_id', v_payment_id, 'amount', v_amount));

    return jsonb_build_object('success', true, 'payment_id', v_payment_id);
  end if;
end;
$$;

revoke execute on function public.verify_and_record_gateway_payment(text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.verify_and_record_gateway_payment(text, uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- get_customer_order_request_status: body-only change (signature unchanged
-- since 0016 -- (p_request_id uuid, p_request_token text)). Once the linked
-- order reaches BILL_REQUESTED/COMPLETED, mints customer_payment_token the
-- first time this is polled after that point (the SELECT on orders is now
-- FOR UPDATE so a concurrent poll from the same browser can never mint two
-- tokens for the same order), and returns it. All existing null-handling for
-- a REJECTED/still-pending request (no linked order at all) is preserved --
-- v_order_status/v_payment_token simply stay null in that case, same as
-- v_order_status did before this change.
-- ---------------------------------------------------------------------------

create or replace function public.get_customer_order_request_status(p_request_id uuid, p_request_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
  v_order_status public.order_status;
  v_payment_token text;
begin
  perform public.enforce_rate_limit('get_customer_order_request_status', p_request_id::text, 60, 60);

  select * into v_request from public.customer_order_requests
  where id = p_request_id and request_token = p_request_token;
  if v_request.id is null then
    raise exception 'Request not found';
  end if;

  if v_request.order_id is not null then
    select order_status, customer_payment_token into v_order_status, v_payment_token
    from public.orders where id = v_request.order_id for update;

    if v_order_status in ('BILL_REQUESTED', 'COMPLETED') and v_payment_token is null then
      update public.orders set customer_payment_token = encode(extensions.gen_random_bytes(16), 'hex')
      where id = v_request.order_id
      returning customer_payment_token into v_payment_token;
    end if;
  end if;

  return jsonb_build_object(
    'status', v_request.status,
    'rejection_reason', v_request.rejection_reason,
    'order_id', v_request.order_id,
    'order_status', v_order_status,
    'payment_token', v_payment_token
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- get_order_bill_for_payment: new anon, rate-limited RPC backing the
-- customer's online-payment page -- shows the current invoice balance before
-- and while paying. Requires customer_payment_token (minted by
-- get_customer_order_request_status above), same "token is the credential"
-- pattern as every other anon RPC in this schema.
-- ---------------------------------------------------------------------------

create or replace function public.get_order_bill_for_payment(p_order_id uuid, p_payment_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_invoice record;
  v_amount_paid numeric(12, 2);
begin
  perform public.enforce_rate_limit('get_order_bill_for_payment', p_order_id::text, 60, 60);

  select * into v_order from public.orders
  where id = p_order_id and customer_payment_token = p_payment_token and customer_payment_token is not null;
  if v_order.id is null then
    raise exception 'Order not found or payment token does not match';
  end if;

  select * into v_invoice from public.invoices where order_id = v_order.id;
  if v_invoice.id is null then
    return jsonb_build_object('status', 'AWAITING_INVOICE');
  end if;

  select coalesce(sum(amount), 0) into v_amount_paid from public.payments where invoice_id = v_invoice.id;

  return jsonb_build_object(
    'status', v_invoice.payment_status::text,
    'invoice_id', v_invoice.id,
    'invoice_number', v_invoice.invoice_number,
    'total_amount', v_invoice.total_amount,
    'amount_paid', v_amount_paid,
    'balance_due', v_invoice.total_amount - v_amount_paid,
    'order_status', v_order.order_status::text
  );
end;
$$;

grant execute on function public.get_order_bill_for_payment(uuid, text) to anon;
