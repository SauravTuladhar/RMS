-- Add FRONTDESK: a fifth staff role for front-of-house staff who seat guests and run
-- the floor, but shouldn't get table-setup (restaurant_tables CRUD) or discount-code
-- authoring power. Scope was confirmed against the existing WAITER boundary, which
-- already matches exactly: operate tables (seat/order/hold/merge/clear) but not set
-- them up, apply discounts but not define them, mark items Served but never
-- force-close an order with an outstanding balance.
--
-- This file ONLY adds the enum value. Postgres refuses to let a brand-new enum value
-- be used (e.g. in a policy's USING clause) within the same transaction that adds it
-- (SQLSTATE 55P04) -- every migration file runs as one transaction, so the actual
-- role-array widening (every RPC/policy that allow-lists WAITER alongside
-- OWNER/ADMIN) lives in 0014_reconcile_frontdesk_rollout_and_qr_ordering.sql, which
-- runs in a later, separate transaction where the value is already committed.

alter type public.app_role add value if not exists 'FRONTDESK';
