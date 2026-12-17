-- ---------------------------------------------------------------------------
-- Gate restaurant signup behind a registration code.
--
-- Anyone who can create an auth.users row (anyone, since signup is public)
-- could previously call create_restaurant_and_admin() and bootstrap a new
-- restaurant + ADMIN for free. This adds a shared registration code that must
-- be supplied at signup time, checked server-side inside the RPC.
--
-- signup_codes is intentionally internal-only: RLS is enabled with *no*
-- policies at all, so neither anon nor authenticated can ever SELECT it
-- directly via PostgREST -- the only reader is the SECURITY DEFINER function
-- below (same internal-only pattern as the helper functions in
-- 0033_customers.sql; here it's a table rather than a function that's kept
-- off-limits to direct client access).
-- ---------------------------------------------------------------------------

create table public.signup_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.signup_codes enable row level security;
-- No policies -- deliberately unreadable/unwritable by anon or authenticated.

insert into public.signup_codes (code) values ('Create Business');

-- Replaces create_restaurant_and_admin(text, text, text): same bootstrap RPC,
-- now requires a valid, active signup code before creating anything.
--
-- Parameter order note: p_signup_code is declared before p_phone (not after,
-- even though it's conceptually the "new 4th" parameter) because Postgres
-- rejects a non-default parameter following a defaulted one at CREATE
-- FUNCTION time ("input parameters after one with a default value must also
-- have defaults") -- (p_restaurant_name, p_full_name, p_phone default null,
-- p_signup_code) does not create. Both call sites
-- (src/features/auth/SignupPage.tsx, src/features/auth/CompleteSetupPage.tsx)
-- already call this via supabase.rpc(name, { ...named params }), i.e. named
-- dispatch through PostgREST, so this reordering has no effect on them.
drop function if exists public.create_restaurant_and_admin(text, text, text);

create or replace function public.create_restaurant_and_admin(
  p_restaurant_name text,
  p_full_name text,
  p_signup_code text,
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

  if not exists (select 1 from public.signup_codes where code = p_signup_code and is_active) then
    raise exception 'Invalid registration code';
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

grant execute on function public.create_restaurant_and_admin(text, text, text, text) to authenticated;
