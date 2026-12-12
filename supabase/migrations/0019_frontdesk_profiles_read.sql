-- FrontDesk now reuses the admin Orders view (restaurant-wide order list,
-- not just their own) to resolve which waiter took each order, the same way
-- that view already resolves it for OWNER/ADMIN. Without this, the
-- `profiles` row of any staff member other than themselves is invisible to
-- FRONTDESK under RLS, so every order would show "Unknown waiter".
--
-- Mirrors the existing OWNER/ADMIN-only profiles_select_same_restaurant_admin
-- policy, scoped to FRONTDESK and read-only (profiles_update_admin is
-- untouched, so FRONTDESK still cannot edit other staff).

create policy profiles_select_same_restaurant_frontdesk on public.profiles
  for select to authenticated
  using (public.is_active_staff(restaurant_id, array['FRONTDESK']::public.app_role[]));
