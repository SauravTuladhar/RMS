-- ---------------------------------------------------------------------------
-- Module toggles, part 2: start enforcing the flags 0037_module_toggles.sql
-- added (restaurant_settings.hotel_module_enabled / restaurant_module_enabled,
-- both boolean not null default true, no enforcement yet). This migration:
--
-- 1. Redefines get_public_hotel_info() (current body confirmed in
--    0031_room_images_and_restaurant_hours.sql, not redefined since) to also
--    return hotel_module_enabled/restaurant_module_enabled, read from
--    restaurant_settings for the same restaurant. restaurant_settings' own
--    RLS is staff-only (see RLS_POLICIES.md), so the public booking site has
--    no other way to learn these flags; this function already runs SECURITY
--    DEFINER and already has the restaurant row in v_restaurant, so it can
--    read the settings row regardless of RLS -- anon still only ever
--    receives these two booleans out of that table, nothing else.
--
-- 2. Redefines create_room_booking (current body confirmed in
--    0034_customer_visit_linking.sql) to raise an exception up front if
--    hotel_module_enabled is false for the room's restaurant, mirroring the
--    exact style of the existing hourly_table_charge_enabled check inside
--    apply_table_hourly_charge (0036_table_hourly_charge.sql): select the
--    settings row, then `if not v_settings.hotel_module_enabled then raise
--    exception ... end if;` before doing anything else. This is the real
--    enforcement boundary for the public booking flow -- hiding the booking
--    UI on the frontend when the module is off is UX only, not security.
--
-- No RLS change: no new table, no new column beyond what 0037 already added.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- get_public_hotel_info(): same body as 0031, plus the two module-toggle
-- flags for the active restaurant.
-- ---------------------------------------------------------------------------

create or replace function public.get_public_hotel_info()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant record;
  v_settings record;
  v_rooms jsonb;
begin
  perform public.enforce_rate_limit('get_public_hotel_info', 'global', 120, 60);

  select * into v_restaurant from public.restaurants where is_active limit 1;
  if v_restaurant.id is null then
    raise exception 'No active property found';
  end if;

  select * into v_settings from public.restaurant_settings where restaurant_id = v_restaurant.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'name', r.name,
    'room_type', r.room_type,
    'description', r.description,
    'max_guests', r.max_guests,
    'nightly_rate', r.nightly_rate,
    'image_url', r.image_url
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
    'hours_text', v_restaurant.hours_text,
    'rooms', v_rooms,
    'hotel_module_enabled', coalesce(v_settings.hotel_module_enabled, true),
    'restaurant_module_enabled', coalesce(v_settings.restaurant_module_enabled, true)
  );
end;
$$;

grant execute on function public.get_public_hotel_info() to anon;

-- ---------------------------------------------------------------------------
-- create_room_booking: body-only change (signature unchanged since 0034).
-- Fetches restaurant_settings one statement earlier than before (it already
-- needed the row for tax_percent, just further down) so the module-toggle
-- check can run before any other validation.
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

  select * into v_room from public.rooms where id = p_room_id and is_active for update;
  if v_room.id is null then
    raise exception 'Room not found';
  end if;

  select * into v_settings from public.restaurant_settings where restaurant_id = v_room.restaurant_id;
  if not v_settings.hotel_module_enabled then
    raise exception 'The hotel module is not enabled for this restaurant';
  end if;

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
