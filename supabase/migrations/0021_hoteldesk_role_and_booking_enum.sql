-- Standalone enum value additions for the new hotel/room-booking module.
-- Kept in their own migration, separate from anything that uses them, so
-- there's no risk of "unsafe use of new value of enum type" -- the same
-- pattern used when FRONTDESK was added in 0011.

alter type public.app_role add value if not exists 'HOTELDESK';
alter type public.notification_type add value if not exists 'NEW_BOOKING';
