-- ---------------------------------------------------------------------------
-- Hotel / Airbnb-style room booking module: rooms, bookings, and their
-- payments, plus the public (anon) RPCs the new booking website calls.
--
-- Mirrors two existing patterns in this schema:
--  - Billing (0005/0015): payment_method/payment_status enums are reused as-is;
--    record_room_booking_payment mirrors record_payment (idempotent, caps at
--    remaining balance).
--  - QR self-ordering (0013/0016): anon never gets direct table access, only
--    grant execute on specific security definer RPCs, each rate-limited via
--    the existing enforce_rate_limit/rpc_rate_limits from 0016. A random
--    reference code lets an anonymous guest look up their own booking later.
-- ---------------------------------------------------------------------------

create type public.room_type as enum ('ROOM_WITH_KITCHEN', 'ROOM_ONLY');
create type public.booking_status as enum ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED');

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  room_type public.room_type not null,
  description text,
  max_guests integer not null default 2 check (max_guests > 0),
  nightly_rate numeric(10, 2) not null check (nightly_rate >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index rooms_restaurant_id_idx on public.rooms (restaurant_id);

create trigger set_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

alter table public.rooms enable row level security;

create policy rooms_all on public.rooms
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]));

create table public.room_bookings (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete restrict,
  booking_reference text not null unique default upper(encode(extensions.gen_random_bytes(5), 'hex')),
  guest_name text not null check (char_length(trim(guest_name)) > 0),
  guest_email text,
  guest_phone text not null check (char_length(trim(guest_phone)) > 0),
  num_guests integer not null check (num_guests > 0),
  check_in date not null,
  check_out date not null check (check_out > check_in),
  nights integer generated always as (check_out - check_in) stored,
  nightly_rate_snapshot numeric(10, 2) not null,
  subtotal numeric(12, 2) not null,
  discount_amount numeric(12, 2) not null default 0,
  tax_percent_snapshot numeric(5, 2) not null default 0,
  tax_amount numeric(12, 2) not null default 0,
  total_amount numeric(12, 2) not null,
  special_requests text,
  status public.booking_status not null default 'PENDING',
  payment_status public.payment_status not null default 'UNPAID',
  source text not null default 'WEBSITE' check (source in ('WEBSITE', 'WALK_IN', 'PHONE')),
  confirmed_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index room_bookings_restaurant_id_idx on public.room_bookings (restaurant_id);
create index room_bookings_room_dates_idx on public.room_bookings (room_id, check_in, check_out);

create trigger set_updated_at
  before update on public.room_bookings
  for each row execute function public.set_updated_at();

alter table public.room_bookings enable row level security;

create policy room_bookings_all on public.room_bookings
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]));

create table public.room_booking_payments (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  booking_id uuid not null references public.room_bookings (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  method public.payment_method not null,
  reference_number text,
  notes text,
  received_by uuid references public.profiles (id) on delete set null,
  create_idempotency_key uuid,
  paid_at timestamptz not null default now(),
  unique (booking_id, create_idempotency_key)
);

create index room_booking_payments_restaurant_id_idx on public.room_booking_payments (restaurant_id);
create index room_booking_payments_booking_id_idx on public.room_booking_payments (booking_id);

alter table public.room_booking_payments enable row level security;

create policy room_booking_payments_all on public.room_booking_payments
  for all to authenticated
  using (public.is_active_staff(restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]))
  with check (public.is_active_staff(restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]));

alter table public.notifications add column related_booking_id uuid references public.room_bookings (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Staff RPCs
-- ---------------------------------------------------------------------------

create or replace function public.confirm_room_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
begin
  select * into v_booking from public.room_bookings where id = p_booking_id for update;
  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;
  if not public.is_active_staff(v_booking.restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_booking.status <> 'PENDING' then
    raise exception 'Only a pending booking can be confirmed';
  end if;

  update public.room_bookings set status = 'CONFIRMED', confirmed_by = auth.uid() where id = p_booking_id;
  perform public.write_audit_log(v_booking.restaurant_id, auth.uid(), 'CONFIRM_BOOKING', 'room_booking', p_booking_id, '{}'::jsonb);
end;
$$;

grant execute on function public.confirm_room_booking(uuid) to authenticated;

create or replace function public.cancel_room_booking(p_booking_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
begin
  select * into v_booking from public.room_bookings where id = p_booking_id for update;
  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;
  if not public.is_active_staff(v_booking.restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_booking.status not in ('PENDING', 'CONFIRMED') then
    raise exception 'Cannot cancel a % booking', v_booking.status;
  end if;

  update public.room_bookings
  set status = 'CANCELLED', cancelled_at = now(), cancellation_reason = p_reason
  where id = p_booking_id;
  perform public.write_audit_log(v_booking.restaurant_id, auth.uid(), 'CANCEL_BOOKING', 'room_booking', p_booking_id,
    jsonb_build_object('reason', p_reason));
end;
$$;

grant execute on function public.cancel_room_booking(uuid, text) to authenticated;

create or replace function public.check_in_room_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
begin
  select * into v_booking from public.room_bookings where id = p_booking_id for update;
  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;
  if not public.is_active_staff(v_booking.restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_booking.status <> 'CONFIRMED' then
    raise exception 'Only a confirmed booking can be checked in';
  end if;

  update public.room_bookings set status = 'CHECKED_IN' where id = p_booking_id;
  perform public.write_audit_log(v_booking.restaurant_id, auth.uid(), 'CHECK_IN_BOOKING', 'room_booking', p_booking_id, '{}'::jsonb);
end;
$$;

grant execute on function public.check_in_room_booking(uuid) to authenticated;

create or replace function public.check_out_room_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
begin
  select * into v_booking from public.room_bookings where id = p_booking_id for update;
  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;
  if not public.is_active_staff(v_booking.restaurant_id, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_booking.status <> 'CHECKED_IN' then
    raise exception 'Only a checked-in booking can be checked out';
  end if;

  update public.room_bookings set status = 'CHECKED_OUT' where id = p_booking_id;
  perform public.write_audit_log(v_booking.restaurant_id, auth.uid(), 'CHECK_OUT_BOOKING', 'room_booking', p_booking_id, '{}'::jsonb);
end;
$$;

grant execute on function public.check_out_room_booking(uuid) to authenticated;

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

grant execute on function public.record_room_booking_payment(
  uuid, numeric, public.payment_method, text, text, uuid
) to authenticated;

-- ---------------------------------------------------------------------------
-- Public (anon) RPCs for the booking website. No RLS policy ever grants anon
-- direct access to rooms/room_bookings -- these security definer functions
-- are the only door in, same as resolve_table_by_qr/submit_customer_order_request.
-- ---------------------------------------------------------------------------

create or replace function public.get_public_hotel_info()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant record;
  v_rooms jsonb;
begin
  perform public.enforce_rate_limit('get_public_hotel_info', 'global', 120, 60);

  select * into v_restaurant from public.restaurants where is_active limit 1;
  if v_restaurant.id is null then
    raise exception 'No active property found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'name', r.name,
    'room_type', r.room_type,
    'description', r.description,
    'max_guests', r.max_guests,
    'nightly_rate', r.nightly_rate
  ) order by r.sort_order, r.name), '[]'::jsonb)
  into v_rooms
  from public.rooms r
  where r.restaurant_id = v_restaurant.id and r.is_active;

  return jsonb_build_object(
    'restaurant_id', v_restaurant.id,
    'name', v_restaurant.name,
    'address', v_restaurant.address,
    'phone', v_restaurant.phone,
    'email', v_restaurant.email,
    'logo_url', v_restaurant.logo_url,
    'rooms', v_rooms
  );
end;
$$;

grant execute on function public.get_public_hotel_info() to anon;

create or replace function public.check_room_availability(p_room_id uuid, p_check_in date, p_check_out date)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room record;
  v_conflict boolean;
begin
  perform public.enforce_rate_limit('check_room_availability', p_room_id::text, 60, 60);

  if p_check_out <= p_check_in then
    raise exception 'Check-out must be after check-in';
  end if;

  select * into v_room from public.rooms where id = p_room_id and is_active for update;
  if v_room.id is null then
    raise exception 'Room not found';
  end if;

  select exists(
    select 1 from public.room_bookings
    where room_id = p_room_id
      and status <> 'CANCELLED'
      and daterange(check_in, check_out) && daterange(p_check_in, p_check_out)
  ) into v_conflict;

  return not v_conflict;
end;
$$;

grant execute on function public.check_room_availability(uuid, date, date) to anon;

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

  insert into public.room_bookings (
    restaurant_id, room_id, guest_name, guest_email, guest_phone, num_guests,
    check_in, check_out, nightly_rate_snapshot, subtotal, tax_percent_snapshot,
    tax_amount, total_amount, special_requests, source
  ) values (
    v_room.restaurant_id, p_room_id, trim(p_guest_name), nullif(trim(p_guest_email), ''), trim(p_guest_phone), p_num_guests,
    p_check_in, p_check_out, v_room.nightly_rate, v_subtotal, coalesce(v_settings.tax_percent, 0),
    v_tax_amount, v_total, nullif(trim(p_special_requests), ''), 'WEBSITE'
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

grant execute on function public.create_room_booking(
  uuid, date, date, text, text, text, integer, text
) to anon;

create or replace function public.get_room_booking_status(p_booking_reference text, p_guest_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
  v_room record;
begin
  perform public.enforce_rate_limit('get_room_booking_status', p_booking_reference, 20, 60);

  select * into v_booking from public.room_bookings
  where booking_reference = upper(trim(p_booking_reference)) and guest_phone = trim(p_guest_phone);
  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  select * into v_room from public.rooms where id = v_booking.room_id;

  return jsonb_build_object(
    'booking_reference', v_booking.booking_reference,
    'room_name', v_room.name,
    'check_in', v_booking.check_in,
    'check_out', v_booking.check_out,
    'nights', v_booking.nights,
    'num_guests', v_booking.num_guests,
    'status', v_booking.status,
    'payment_status', v_booking.payment_status,
    'total_amount', v_booking.total_amount
  );
end;
$$;

grant execute on function public.get_room_booking_status(text, text) to anon;
