-- ---------------------------------------------------------------------------
-- Merge the OWNER role into ADMIN.
--
-- OWNER and ADMIN already had identical permissions everywhere -- every RLS
-- policy and RPC authorization check that mentioned one also mentioned the
-- other. Going forward there is a single restaurant-manager role: ADMIN.
--
-- 'OWNER' is NOT removed from the public.app_role enum itself -- Postgres
-- enum value removal requires recreating the type and every function that
-- references public.app_role in its signature (dozens, across prior
-- migrations), which is high-risk for no behavioral benefit. The value is
-- simply retired: nothing in the app assigns or checks for it anymore after
-- this migration.
-- ---------------------------------------------------------------------------

-- The prevent_privilege_escalation trigger (0008_rls_policies.sql) requires the
-- caller to be an active OWNER/ADMIN per auth.uid(), which is null in a migration
-- (no authenticated session) -- disable it for this one trusted, server-run update.
alter table public.profiles disable trigger prevent_privilege_escalation;
update public.profiles set role = 'ADMIN' where role = 'OWNER';
alter table public.profiles enable trigger prevent_privilege_escalation;

-- Replaces create_restaurant_and_owner(): same bootstrap RPC (a freshly
-- signed-up user creates their own restaurant and a profile for themselves),
-- but the created profile is now ADMIN instead of OWNER.
create or replace function public.create_restaurant_and_admin(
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
  values (auth.uid(), v_restaurant_id, p_full_name, v_email, p_phone, 'ADMIN');

  perform public.write_audit_log(
    v_restaurant_id, auth.uid(), 'CREATE', 'restaurant', v_restaurant_id,
    jsonb_build_object('name', p_restaurant_name)
  );

  return v_restaurant_id;
end;
$$;

grant execute on function public.create_restaurant_and_admin(text, text, text) to authenticated;

revoke execute on function public.create_restaurant_and_owner(text, text, text) from authenticated;
drop function public.create_restaurant_and_owner(text, text, text);
