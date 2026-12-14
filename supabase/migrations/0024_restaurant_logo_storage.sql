-- ---------------------------------------------------------------------------
-- Storage bucket for restaurant logos, uploaded from Settings and shown on
-- the public booking site. Public read (for the public-facing pages that
-- display the logo without auth); writes restricted to OWNER/ADMIN of the
-- restaurant named by the first path segment (convention: {restaurant_id}/{filename}).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('restaurant-logos', 'restaurant-logos', true)
on conflict (id) do nothing;

create policy "restaurant_logos_public_read" on storage.objects
  for select using (bucket_id = 'restaurant-logos');

create policy "restaurant_logos_staff_insert" on storage.objects
  for insert with check (
    bucket_id = 'restaurant-logos'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['OWNER', 'ADMIN']::public.app_role[])
  );

create policy "restaurant_logos_staff_update" on storage.objects
  for update using (
    bucket_id = 'restaurant-logos'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['OWNER', 'ADMIN']::public.app_role[])
  );

create policy "restaurant_logos_staff_delete" on storage.objects
  for delete using (
    bucket_id = 'restaurant-logos'
    and public.is_active_staff(((storage.foldername(name))[1])::uuid, array['OWNER', 'ADMIN']::public.app_role[])
  );
