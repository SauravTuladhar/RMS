# Database Schema

Source of truth: `supabase/migrations/0001` through `0027`. This document is a
table-by-table reference generated from those migrations; if the two ever disagree,
the SQL wins.

### What changed after `0013`

- **`0014_reconcile_frontdesk_rollout_and_qr_ordering.sql`** — a reconciliation
  migration: production drift meant some of what `0011`-`0013` claimed to do (FRONTDESK
  role usability, RESERVED-table ordering, QR self-ordering) hadn't actually taken full
  effect, so `0014` re-applies the real, current bodies of every RPC those migrations
  touched. Treat `0014` as authoritative over `0011`-`0013` for any function it also
  defines.
- **`0015_frontdesk_billing_inventory_expenses.sql`** — gives FRONTDESK the same
  Billing/Inventory/Expenses access as OWNER/ADMIN (RLS policies + `generate_invoice`,
  `record_payment`, `process_refund`, `record_purchase`).
- **`0016_rate_limit_anon_ordering_rpcs.sql`** — adds `rpc_rate_limits` +
  `enforce_rate_limit()`, called from the three RPCs granted to `anon`
  (`resolve_table_by_qr`, `submit_customer_order_request`,
  `get_customer_order_request_status`) to cap QR/table-id guessing and request
  flooding, since PostgREST gives these no reliable client IP to key off.
- **`0017_client_error_logs.sql`** — adds `client_error_logs` + `log_client_error()` so
  the frontend ErrorBoundary and RPC-call catch blocks have somewhere durable to record
  failures, reviewable by OWNER/ADMIN.

### What changed after `0017`

- **`0018_fix_ready_notification_null_waiter.sql`** / **`0019_frontdesk_profiles_read.sql`**
  / **`0020_notification_coverage_fixes.sql`** — small notification/RLS fixes, no
  schema shape change.
- **`0021_hoteldesk_role_and_booking_enum.sql`** — adds the `HOTELDESK` value to
  `app_role` and `NEW_BOOKING` to `notification_type` (standalone, since Postgres
  disallows using a brand-new enum value in the same transaction it was added in).
- **`0022_hotel_rooms_and_bookings.sql`** — the hotel/room-booking module: `rooms`,
  `room_bookings`, `room_booking_payments` (see the dedicated section below), the
  `room_type`/`booking_status` enums, five staff RPCs, and four public (`anon`) RPCs
  for a booking website — mirrors the billing (idempotent payments) and QR-ordering
  (anon-via-`security definer`-RPC-only) patterns already in this schema.
- **`0023_rename_waiter_and_frontdesk_roles.sql`** — renames the `app_role` enum
  values `WAITER` → `SERVICE` and `FRONTDESK` → `RESTRODESK` (`alter type ... rename
  value`, so existing `profiles.role` rows flip automatically). Every function/policy
  with a literal `'WAITER'`/`'FRONTDESK'` role check was reissued with the new
  literal. Also updates the `discounts_select`/`discounts_write` policies to the new
  names (see [RLS_POLICIES.md](./RLS_POLICIES.md)). Column/index/variable names that
  merely contain the words "waiter"/"frontdesk" (e.g. `orders.waiter_id`,
  `orders_waiter_id_idx`) are deliberately left unchanged — they're internal, never
  rendered to a user.
- **`0024_restaurant_logo_storage.sql`** — Storage bucket/policy for restaurant
  logos, no table/enum change.
- **`0025_merge_owner_role_into_admin.sql`** — every `profiles.role = 'OWNER'` row is
  updated to `'ADMIN'`, and `create_restaurant_and_owner()` is dropped in favor of
  `create_restaurant_and_admin(p_restaurant_name, p_full_name, p_phone default null)`
  (same bootstrap behavior, creates an `ADMIN` instead). `OWNER` is **not** removed
  from the `app_role` enum itself (dropping an enum value requires recreating the
  type and every function signature referencing it — high-risk for no behavioral
  benefit); it's simply retired — nothing assigns or checks for it anymore. A few
  RPC bodies predating this migration still carry the now-dead `'OWNER'` literal
  alongside `'ADMIN'` in their role-check array; harmless, since no profile is ever
  `OWNER` again.
- **`0026_fix_discount_select_and_allow_clear_after_bill.sql`** /
  **`0027_fix_held_order_table_id_collision.sql`** — bug fixes, no schema shape
  change.

### Current authoritative definition of each repeatedly-redefined RPC

Several RPCs have been through more than one `create or replace function` across the
migration history below. Rather than re-deriving "what does this function actually do
right now" from git history each time, here's where each one currently stands:

| Function | Current definition lives in |
| --- | --- |
| `create_order_with_items` | `0014` (adds RESERVED-table seating) |
| `add_order_batch`, `update_order_item_status`, `request_bill`, `close_table`, `apply_order_discount`, `hold_order_and_release_table`, `resume_held_order`, `merge_tables`, `transfer_order_table` | `0014` |
| `recompute_order_status` | `0010` |
| `generate_invoice`, `record_payment`, `process_refund` | `0015` (adds FRONTDESK) |
| `record_purchase` | `0015` (adds FRONTDESK) |
| `resolve_table_by_qr`, `submit_customer_order_request`, `get_customer_order_request_status` | `0016` (adds rate limiting) |
| `approve_customer_order_request`, `reject_customer_order_request` | `0014` |
| `is_active_staff`, `current_restaurant_id`, `current_role`, `set_updated_at`, `write_audit_log`, `insert_priced_order_items`, `recompute_order_totals` | `0008`/`0009`/`0004`/`0005` — defined once, never redefined |

All tables use `uuid` primary keys (`gen_random_uuid()`), `NUMERIC` for every monetary
column, and `created_at`/`updated_at timestamptz` columns kept current by the shared
`set_updated_at()` trigger. Multi-tenancy is enforced throughout via `restaurant_id`
(see [DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md) and
[RLS_POLICIES.md](./RLS_POLICIES.md)).

## Enums (`0001_extensions_and_helpers.sql`, `0006`, `0007`, `0010`, `0011`, `0013`, `0021`, `0022`)

| Enum | Values |
|---|---|
| `app_role` | `OWNER` (**retired** — merged into `ADMIN` by `0025`, value kept in the type for compatibility but never assigned again), `ADMIN`, `SERVICE` (renamed from `WAITER` by `0023`), `CHEF`, `RESTRODESK` (renamed from `FRONTDESK` by `0011`/`0023`), `HOTELDESK` (added `0021`) |
| `order_type` | `DINE_IN`, `TAKEAWAY`, `DELIVERY` |
| `order_status` | `OPEN`, `IN_PROGRESS`, `READY`, `SERVED`, `BILL_REQUESTED`, `COMPLETED`, `CANCELLED`, `WRITTEN_OFF` (added `0010`, for manager write-offs — excluded from revenue reporting, see `DATABASE_RELATIONSHIPS.md`) |
| `order_item_status` | `NEW`, `ACCEPTED`, `PREPARING`, `READY`, `SERVED`, `CANCELLED` |
| `table_status` | `AVAILABLE`, `OCCUPIED`, `RESERVED`, `BILL_REQUESTED`, `CLEANING` |
| `payment_method` | `CASH`, `CARD`, `ESEWA`, `KHALTI`, `BANK_TRANSFER`, `OTHER` |
| `payment_status` | `UNPAID`, `PARTIALLY_PAID`, `PAID`, `REFUNDED` (also used by `room_bookings`, see Hotel module below) |
| `discount_type` | `PERCENTAGE`, `FIXED_AMOUNT` |
| `inventory_transaction_type` | `PURCHASE`, `CONSUMPTION`, `ADJUSTMENT`, `WASTE` |
| `expense_category` | `RENT`, `ELECTRICITY`, `WATER`, `SALARY`, `RAW_MATERIALS`, `MAINTENANCE`, `MARKETING`, `OTHER` |
| `notification_type` | `NEW_ORDER`, `ORDER_READY`, `BILL_REQUESTED`, `LOW_STOCK`, `PAYMENT_RECORDED`, `GENERAL`, `CUSTOMER_ORDER_REQUEST` (added `0013`), `NEW_BOOKING` (added `0021`) |
| `customer_order_request_status` | `PENDING`, `APPROVED`, `REJECTED` (added `0013`) |
| `room_type` | `ROOM_WITH_KITCHEN`, `ROOM_ONLY` (added `0022`) |
| `booking_status` | `PENDING`, `CONFIRMED`, `CHECKED_IN`, `CHECKED_OUT`, `CANCELLED` (added `0022`) |

### SERVICE / RESTRODESK roles (renamed `0023`, formerly WAITER / FRONTDESK)

`RESTRODESK` (originally `FRONTDESK`, `0011_frontdesk_role.sql`) is front-of-house
staff who seat guests and run the floor without table-setup or discount-code
authoring power. At the data layer it's simply added alongside `SERVICE` (originally
`WAITER`) in every operational RPC's role check (`create_order_with_items`,
`add_order_batch`, `update_order_item_status`, `request_bill`, `close_table`,
`hold_order_and_release_table`, `resume_held_order`, `merge_tables`,
`transfer_order_table`, `apply_order_discount`) and the `discounts` SELECT policy —
it never gets table-setup (`restaurant_tables` insert/delete), menu write,
discount-definition, `force_close_order`, or billing access, which stay
`ADMIN`-only exactly as they were before (billing was later extended to RESTRODESK
by `0015`, see below). `0023_rename_waiter_and_frontdesk_roles.sql` renamed both
roles (`WAITER`→`SERVICE`, `FRONTDESK`→`RESTRODESK`) via `alter type ... rename
value`, reissuing every function/policy that had the old literal hardcoded. The
frontend reuses the Service feature pages verbatim under a parallel `/restrodesk/*`
route namespace (with `/waiter/*` and `/frontdesk/*` kept as redirects) — see
[SETUP_GUIDE.md](./SETUP_GUIDE.md).

## Core tenancy (`0002_core_restaurant.sql`)

- **restaurants** — one row per tenant. `is_active` lets a restaurant be suspended
  without deleting its data.
- **profiles** — one row per `auth.users` row (`id` is a FK to `auth.users.id`). Holds
  `restaurant_id` and `role`; this table, not any client JWT claim, is the single source
  of truth RLS reads from. `email` is unique; `is_active = false` deactivates an account
  without deleting it.
- **restaurant_settings** — one row per restaurant. `tax_percent` / `service_charge_percent`
  are configured here, never hardcoded in application code. `next_order_sequence` /
  `next_invoice_sequence` back the sequential numbering used by the order/invoice RPCs.

## Tables & menu (`0003_tables_menu.sql`, `qr_token` added in `0013`)

- **restaurant_tables** — floor tables. `(restaurant_id, table_number)` unique.
  `status` is one of `table_status`. `qr_token` (text, unique, defaults to a random
  16-byte hex string) is the table's "credential" for QR self-ordering — the public
  ordering URL is `/order/{table_id}/{qr_token}`. Rotating it (Admin's "Regenerate"
  button, backed by `regenerate_table_qr_token()`) immediately invalidates any
  previously printed code for that table.
- **menu_categories** — `(restaurant_id, name)` unique; `display_order` controls the
  waiter-facing menu order.
- **menu_items** — `base_price` is the default price when an item has no variant.
  `is_available` drives real-time menu visibility for waiter/kitchen; `is_archived` is
  the soft-delete flag.
- **menu_item_variants** — e.g. Chicken Momo Regular/Fried/Jhol at different prices;
  `(menu_item_id, name)` unique, one `is_default` per item (not DB-enforced, set by the
  admin UI in a later phase).
- **menu_item_addons** — e.g. Extra cheese / Extra sauce; `(menu_item_id, name)` unique.

## Orders (`0004_orders.sql`)

- **orders** — one row per customer order. `order_number` is unique per restaurant,
  allocated under a row lock on `restaurant_settings.next_order_sequence` (see
  `create_order_with_items` in [RLS_POLICIES.md](./RLS_POLICIES.md)'s companion, the RPC
  file). `create_idempotency_key` lets a client safely retry a submission.
- **order_batches** — one row per "kitchen ticket". The first batch is created with the
  order; adding more items later (spec's "order batching" feature) creates a new batch
  instead of resending earlier items.
- **order_items** — individual line items, carrying a **price snapshot**
  (`unit_price`, `item_name`, `variant_name`, `addons` jsonb) taken at order time, plus
  its own `status` (`order_item_status`) for item-level kitchen tracking.
- **order_item_status_history** / **order_status_history** — append-only, populated
  automatically by `AFTER UPDATE` triggers whenever `order_items.status` or
  `orders.order_status` actually changes (never written to directly by the client).

`order_batches`, `order_items`, and both history tables carry a **denormalized**
`restaurant_id`, auto-filled by a `BEFORE INSERT` trigger from their parent — this lets
RLS filter on `restaurant_id` directly instead of joining up through `orders` on every
row check.

## Billing (`0005_billing.sql`)

- **discounts** — named, reusable discount definitions (e.g. "Staff Meal 20%").
- **invoices** — one per order (`order_id` unique). All monetary fields plus
  `tax_percent_snapshot` / `service_charge_percent_snapshot` are frozen at generation
  time, so a later edit to `restaurant_settings` or a menu price never changes a
  historical invoice.
- **invoice_items** — the line-item snapshot backing an invoice, copied from
  `order_items` at generation time.
- **payments** — supports partial and split payments: multiple rows per invoice.
  `create_idempotency_key` prevents a retried request from double-charging.
- **payment_refunds** — always references a `payment_id`; a refund can never exceed
  what remains un-refunded on that payment (enforced in `process_refund`).

## Inventory & expenses (`0006_inventory_expenses.sql`)

- **suppliers**, **inventory_ingredients**, **recipes** (menu item ↔ ingredient,
  with the quantity consumed per unit sold), **purchases** (restocking),
  **inventory_transactions** (append-only ledger of every stock change).
  A partial unique index on `inventory_transactions(reference_order_item_id,
  ingredient_id) WHERE type = 'CONSUMPTION'` guarantees the auto-deduction RPC can
  never double-deduct the same order item.
- **expenses** — restaurant operating costs by category.

## Notifications & audit (`0007_notifications_audit.sql`)

- **notifications** — targeted at either a specific `recipient_id` or broadcast to a
  whole `recipient_role` within a restaurant (e.g. "notify all CHEFs of a new order").
- **audit_logs** — append-only; every RPC in `0009_rpc_functions.sql` writes here via
  `write_audit_log()`.

## Customer self-ordering (`0013_customer_qr_ordering.sql`)

- **customer_order_requests** — one row per QR-submitted order request: `table_id`,
  optional `customer_name`/`customer_count`, `items` (jsonb, **the same shape**
  `insert_priced_order_items` already expects — `{menu_item_id, variant_id, quantity,
  addon_ids, special_instructions}[]` — so no pricing logic is duplicated),
  `status` (`PENDING`/`APPROVED`/`REJECTED`), `rejection_reason`, the resulting
  `order_id` once approved, `reviewed_by`/`reviewed_at`, and `request_token` (unique,
  random) — the customer's browser holds this to poll its own request's status via
  `get_customer_order_request_status()`; nobody else can derive it.
- No table has direct INSERT/UPDATE RLS access to this table (not even staff) — every
  write goes through a `SECURITY DEFINER` RPC: `submit_customer_order_request()`
  (anonymous), `approve_customer_order_request()` / `reject_customer_order_request()`
  (staff). Approval doesn't reimplement order creation — it calls
  `create_order_with_items()`/`add_order_batch()` directly, so an approved request
  becomes a normal order through the exact same kitchen pipeline as a staff-entered
  one. See [RLS_POLICIES.md](./RLS_POLICIES.md) for the full anonymous-access model.

## Hotel module (`0021_hoteldesk_role_and_booking_enum.sql`, `0022_hotel_rooms_and_bookings.sql`)

A parallel, Airbnb-style room-booking business line alongside the restaurant,
staffed by the `HOTELDESK` role (plus `ADMIN`) and fed by a public, unauthenticated
booking website. Mirrors two existing patterns in this schema rather than inventing
new ones: billing (idempotent, balance-capped payments, `0005`/`0015`) and QR
self-ordering (anon access only through rate-limited `SECURITY DEFINER` RPCs,
`0013`/`0016`).

- **rooms** — one row per bookable room. `room_type` (`ROOM_WITH_KITCHEN` /
  `ROOM_ONLY`), `max_guests` (int, >0, default 2), `nightly_rate` (numeric(10,2),
  >=0), `is_active` (soft-delete/archive flag), `sort_order` (controls display order
  on both the staff Rooms page and the public booking site).
- **room_bookings** — one row per booking. `room_id` → `rooms` (restrict — a room
  with any booking history can't be deleted out from under it).
  `booking_reference` (unique, auto-generated 10-char hex code — the guest's
  lookup key, paired with their phone number). `check_in`/`check_out` (date;
  `check_out > check_in` enforced); `nights` is a generated column
  (`check_out - check_in`). Pricing is snapshotted at booking time exactly like
  invoices: `nightly_rate_snapshot`, `subtotal`, `discount_amount`,
  `tax_percent_snapshot`, `tax_amount`, `total_amount` — a later change to the
  room's `nightly_rate` or the restaurant's `tax_percent` never alters an existing
  booking. `status` (`booking_status`: `PENDING` → `CONFIRMED` → `CHECKED_IN` →
  `CHECKED_OUT`, or → `CANCELLED` from `PENDING`/`CONFIRMED`) and `payment_status`
  (the existing `payment_status` enum, reused as-is) are tracked independently.
  `source` (`WEBSITE`/`WALK_IN`/`PHONE`) records how the booking originated — every
  booking through the public site is `WEBSITE`. `confirmed_by` → `profiles`,
  `cancelled_at`/`cancellation_reason` set on cancellation.
- **room_booking_payments** — one row per payment against a booking, mirroring
  `payments`/`invoices`: `amount` (>0), `method` (the existing `payment_method`
  enum), `create_idempotency_key` (unique per `(booking_id, key)`, so a retried
  payment request never double-charges), `received_by` → `profiles`.
  `record_room_booking_payment()` caps the running total at the booking's
  `total_amount` and flips `payment_status` to `PARTIALLY_PAID`/`PAID` accordingly —
  exactly the `record_payment()` pattern.
- **notifications.related_booking_id** — new nullable FK → `room_bookings` (set
  null on delete), populated when `create_room_booking()` notifies
  `HOTELDESK`/`ADMIN` of a new `NEW_BOOKING`.

**Staff RPCs** (`HOTELDESK`/`ADMIN`, each does its own `is_active_staff` check):
`confirm_room_booking`, `cancel_room_booking`, `check_in_room_booking`,
`check_out_room_booking`, `record_room_booking_payment` — see
[API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for signatures.

**Public (`anon`) RPCs**, each rate-limited via the existing `enforce_rate_limit()`
from `0016`: `get_public_hotel_info()`, `check_room_availability()`,
`create_room_booking()`, `get_room_booking_status()`. As with QR self-ordering, no
RLS policy ever grants `anon` direct access to `rooms`/`room_bookings`/
`room_booking_payments` — these four `SECURITY DEFINER` functions are the only door
in. See [RLS_POLICIES.md](./RLS_POLICIES.md) for the full anonymous-access model and
[API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for signatures.

See [RLS_POLICIES.md](./RLS_POLICIES.md) for who can read/write each table, and
[DATABASE_SETUP.md](./DATABASE_SETUP.md) for how to stand this schema up on a real
Supabase project.
