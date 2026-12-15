-- ---------------------------------------------------------------------------
-- Public website pass 1: room photos + data-driven restaurant hours.
--
-- Adds rooms.image_url (same shape as the existing menu_items.image_url) and
-- restaurants.hours_text (free-form hours copy, alongside address/phone/email
-- on the same table -- see 0002_core_restaurant.sql). Creates a room-images
-- storage bucket mirroring the exact public-read / staff-write RLS pattern
-- used for menu-images (0010_table_lifecycle_and_enhancements.sql) and
-- restaurant-logos (0024_restaurant_logo_storage.sql). Finally, redefines
-- get_public_hotel_info() (current body confirmed in
-- 0022_hotel_rooms_and_bookings.sql, not redefined since) to also return the
-- new fields.
-- ---------------------------------------------------------------------------

alter table public.rooms add column if not exists image_url text;
alter table public.restaurants add column if not exists hours_text text;

-- ---------------------------------------------------------------------------
-- Storage bucket for room photos. Public read (shown on the public booking
-- site without auth); writes restricted to staff of the restaurant named by
-- the first path segment (convention: {restaurant_id}/{room_id}/{filename}).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('room-images', 'room-images', true)
on conflict (id) do nothing;

create policy "room_images_public_read" on storage.objects
  for select using (bucket_id = 'room-images');

create policy "room_images_staff_insert" on storage.objects
  for insert with check (
    bucket_id = 'room-images'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[])
  );

create policy "room_images_staff_update" on storage.objects
  for update using (
    bucket_id = 'room-images'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[])
  );

create policy "room_images_staff_delete" on storage.objects
  for delete using (
    bucket_id = 'room-images'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['HOTELDESK', 'OWNER', 'ADMIN']::public.app_role[])
  );

-- ---------------------------------------------------------------------------
-- get_public_hotel_info(): same body as 0022, plus image_url per room and
-- hours_text on the restaurant.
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
    'rooms', v_rooms
  );
end;
$$;

grant execute on function public.get_public_hotel_info() to anon;
