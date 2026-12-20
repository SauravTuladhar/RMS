-- ---------------------------------------------------------------------------
-- Module toggles: this is a combined restaurant + hotel product, and not every
-- tenant runs both halves. `hotel_module_enabled` / `restaurant_module_enabled`
-- are pure feature-flag columns on restaurant_settings letting a tenant turn
-- off the half of the product it doesn't use -- default true on both, so
-- existing restaurants (and any new signup) keep running both modules exactly
-- as before until an ADMIN opts out of one.
--
-- No RLS change needed: the existing restaurant_settings_select/_update
-- policies already cover every column on this table (any active staff can
-- read, only ADMIN can write), so a new column needs no new policy.
--
-- No create_restaurant_and_admin change needed: it already inserts only
-- restaurant_id into restaurant_settings and lets every other column take its
-- column default, so both new columns default to true there too.
--
-- Enforcement (e.g. blocking create_room_booking when hotel_module_enabled is
-- false) is deliberately deferred to a later migration -- this one only adds
-- the flags.
-- ---------------------------------------------------------------------------

alter table public.restaurant_settings
  add column hotel_module_enabled boolean not null default true;

alter table public.restaurant_settings
  add column restaurant_module_enabled boolean not null default true;
