# Database Schema

Source of truth: `supabase/migrations/0001` through `0036`. This document is a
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
  (same bootstrap behavior, creates an `ADMIN` instead; superseded by `0035`, which
  adds a required `p_signup_code` parameter — see below). `OWNER` is **not** removed
  from the `app_role` enum itself (dropping an enum value requires recreating the
  type and every function signature referencing it — high-risk for no behavioral
  benefit); it's simply retired — nothing assigns or checks for it anymore. A few
  RPC bodies predating this migration still carry the now-dead `'OWNER'` literal
  alongside `'ADMIN'` in their role-check array; harmless, since no profile is ever
  `OWNER` again.
- **`0026_fix_discount_select_and_allow_clear_after_bill.sql`** /
  **`0027_fix_held_order_table_id_collision.sql`** — bug fixes, no schema shape
  change.

### What changed after `0027`

- **`0028_discount_authorization_and_role_restriction.sql`** — `apply_order_discount`
  is narrowed to RESTRODESK/ADMIN (SERVICE loses the ability to apply a discount at
  all), and any discount with `requires_authorization = true` now additionally
  requires ADMIN specifically. Clearing a discount (`p_discount_id = null`) is exempt
  from the new check. No schema shape change — `discounts.requires_authorization`
  already existed; this migration just starts enforcing it.
- **`0029_hold_expiry_infra.sql`** / **`0030_schedule_hold_expiry_notifications.sql`**
  — the first scheduled-job infrastructure in this schema. `0029` adds
  `notification_type.HOLD_EXPIRED` and `orders.held_expiry_notified` (reset to
  `false` whenever an order is (re-)held, by a body-only update to
  `hold_order_and_release_table`). `0030` enables `pg_cron` and adds
  `notify_expired_holds()`, scheduled every 5 minutes
  (`cron.schedule('notify-expired-holds', '*/5 * * * *', ...)`), which broadcasts one
  `HOLD_EXPIRED` notification per newly-expired hold to `ADMIN`/`RESTRODESK` and
  flips `held_expiry_notified` so it never re-notifies the same expiry.
- **`0031_room_images_and_restaurant_hours.sql`** — public website pass 1:
  `rooms.image_url` and `restaurants.hours_text` (both nullable text, mirroring
  `menu_items.image_url`), a public-read/staff-write `room-images` storage bucket
  (same pattern as `menu-images`/`restaurant-logos`), and a body-only
  `get_public_hotel_info()` update to return the new fields.
- **`0032_public_menu_rpc.sql`** — `get_public_menu(p_restaurant_id)`, a new
  `anon`/`authenticated`, rate-limited `SECURITY DEFINER` RPC backing the public
  `/menu` page, mirroring `get_public_hotel_info()`'s anon-read pattern for
  `menu_categories`/`menu_items` (which otherwise have no `anon` SELECT policy
  outside the QR-ordering one scoped to `0013`).
- **`0033_customers.sql`** / **`0034_customer_visit_linking.sql`** — adds a
  `customers` entity and wires it into every existing order/booking flow; see the
  dedicated [Customer loyalty / repeat visits](#customer-loyalty--repeat-visits-0033_customerssql-0034_customer_visit_linkingsql)
  section below.

### What changed after `0034`

- **`0035_signup_access_code.sql`** — gates self-service restaurant signup behind
  a shared registration code. Adds `signup_codes` (internal-only — RLS enabled,
  zero policies, never selectable by `anon`/`authenticated`; see
  [RLS_POLICIES.md](./RLS_POLICIES.md)), seeded with one row (`code =
  'Create Business'`). `create_restaurant_and_admin` is dropped and recreated
  with a new required `p_signup_code text` parameter, checked against
  `signup_codes` (`code` matches and `is_active`) before any insert happens; see
  [Current authoritative definition of each repeatedly-redefined RPC](#current-authoritative-definition-of-each-repeatedly-redefined-rpc)
  below for the exact signature (the parameter order isn't simply
  "append `p_signup_code` at the end" — see the note there).

### What changed after `0035`

- **`0036_table_hourly_charge.sql`** — an opt-in per-hour table occupancy
  charge: `restaurant_settings.hourly_table_charge_enabled` (default `false`),
  a new admin-managed preset list `table_hourly_rates`, `restaurant_tables.occupied_at`
  (stamped/cleared by a new `set_table_occupied_at` trigger on *every*
  status-changing update, not just one specific RPC), three new nullable
  columns on `orders` (`hourly_rate`, `hourly_occupied_hours`,
  `hourly_charge_amount`) and three matching frozen snapshot columns on
  `invoices`, and two new RPCs, `apply_table_hourly_charge`/
  `remove_table_hourly_charge` — see the dedicated
  [Per-hour table occupancy charge](#per-hour-table-occupancy-charge-0036_table_hourly_chargesql)
  section below. `recompute_order_totals` and `generate_invoice` are both
  redefined (body-only, no signature change) to fold the charge into the
  taxable base / snapshot it onto the invoice, respectively.

### What changed after `0036`

- **`0037_module_toggles.sql`** — two new feature-flag columns on
  `restaurant_settings`, `hotel_module_enabled` / `restaurant_module_enabled`
  (`boolean not null default true` each), letting a tenant of this combined
  restaurant+hotel product disable the half it doesn't use. See
  [Module toggles](#module-toggles-0037_module_togglessql) below. No RLS or
  RPC change — the existing `restaurant_settings_select`/`_update` policies
  already cover any new column on the table, and
  `create_restaurant_and_admin` already inserts only `restaurant_id` into
  `restaurant_settings`, letting every other column (including these two)
  take its column default. Enforcement (e.g. blocking `create_room_booking`
  when `hotel_module_enabled` is `false`) is deferred to a later migration.

### What changed after `0037`

- **`0038_module_toggle_enforcement.sql`** — starts enforcing the two
  `0037` flags. `get_public_hotel_info()` is redefined (body-only) to also
  return `hotel_module_enabled`/`restaurant_module_enabled` for the active
  restaurant, read from its `restaurant_settings` row — the public booking/
  restaurant pages have no other way to learn these flags, since
  `restaurant_settings`' own RLS is staff-only, but `get_public_hotel_info`
  already runs `SECURITY DEFINER` with the restaurant row in hand, and only
  ever surfaces these two booleans from that table, nothing else.
  `create_room_booking` is redefined (body-only, signature unchanged since
  `0034`) to raise an exception up front — right after the room lookup,
  before any date/guest-field validation — if `hotel_module_enabled` is
  `false` for that room's restaurant, mirroring the exact style of the
  existing `hourly_table_charge_enabled` check inside
  `apply_table_hourly_charge` (`0036`). This is the real enforcement
  boundary for the public booking flow; everything else about the module
  toggle (hiding the booking UI when the flag is off) is UX only. No RLS
  change — no new table, no new column beyond what `0037` already added.

### Current authoritative definition of each repeatedly-redefined RPC

Several RPCs have been through more than one `create or replace function` across the
migration history below. Rather than re-deriving "what does this function actually do
right now" from git history each time, here's where each one currently stands:

| Function | Current definition lives in |
| --- | --- |
| `create_restaurant_and_admin` | `0035` — signature is now `(p_restaurant_name text, p_full_name text, p_signup_code text, p_phone text default null)` (`p_signup_code` is required, checked against `signup_codes`). Note the declared order: `p_signup_code` comes *before* the defaulted `p_phone`, not after it — Postgres rejects a non-default parameter following a defaulted one at `create function` time, so the new required parameter couldn't simply be appended last. Both call sites (`src/features/auth/SignupPage.tsx`, `src/features/auth/CompleteSetupPage.tsx`) call it via `supabase.rpc(name, { ...namedParams })`, i.e. named dispatch, so the reordering is invisible to them. |
| `create_order_with_items` | `0014` (adds RESERVED-table seating) |
| `add_order_batch`, `update_order_item_status`, `request_bill`, `close_table`, `resume_held_order`, `merge_tables`, `transfer_order_table` | `0014` |
| `apply_order_discount` | `0028` (restricts to RESTRODESK/ADMIN, enforces `requires_authorization`) |
| `hold_order_and_release_table` | `0029` (resets `held_expiry_notified` on (re-)hold) |
| `recompute_order_status` | `0010` |
| `recompute_order_totals` | `0036` (folds `hourly_charge_amount` into the taxable base; `subtotal` itself still means items-only) |
| `generate_invoice` | `0036` (adds the three `hourly_*_snapshot` columns to the insert; role check and every other behavior unchanged since `0015`) |
| `process_refund` | `0015` (adds FRONTDESK) |
| `record_payment` | `0034` (credits the order's linked customer via `add_customer_spend`; FRONTDESK/RESTRODESK access from `0015` unchanged) |
| `record_purchase` | `0015` (adds FRONTDESK) |
| `resolve_table_by_qr` | `0016` (adds rate limiting) |
| `get_customer_order_request_status` | superseded by `0039`, see below |
| `submit_customer_order_request` | `0034` (adds optional `p_customer_phone`; the only RPC in this schema whose signature changed via drop + recreate rather than body-only `create or replace` — see the Customer loyalty section below) |
| `approve_customer_order_request` | `0034` (links the resulting order to a customer by phone, if one was captured) |
| `reject_customer_order_request` | `0014` |
| `create_room_booking` | `0038` (raises an exception up front if `hotel_module_enabled` is `false` for the room's restaurant; `0034`'s customer-linking behavior unchanged) |
| `record_room_booking_payment` | `0034` (credits the booking's linked customer via `add_customer_spend`) |
| `get_public_hotel_info` | `0038` (also returns `hotel_module_enabled`/`restaurant_module_enabled`; `0031`'s `image_url`/`hours_text` fields unchanged) |
| `get_public_menu` | `0032` — new |
| `get_customer_order_request_status` | `0039` (mints/returns `orders.customer_payment_token` once the linked order reaches `BILL_REQUESTED`/`COMPLETED`; signature unchanged since `0016`, rate limiting unchanged) |
| `create_gateway_payment_intent`, `verify_and_record_gateway_payment`, `get_order_bill_for_payment` | `0039` — new; the first two are `service_role`-only (never `anon`/`authenticated`) |
| `notify_expired_holds` | `0030` — new, run by `pg_cron` every 5 minutes, never called by the client |
| `upsert_customer_visit`, `add_customer_spend`, `link_order_to_customer` | `0033` — new; the first two are internal helpers with no client grant (same style as `write_audit_log`/`recompute_order_totals`) |
| `is_active_staff`, `current_restaurant_id`, `current_role`, `set_updated_at`, `write_audit_log`, `insert_priced_order_items` | `0008`/`0009`/`0004`/`0005` — defined once, never redefined |
| `apply_table_hourly_charge`, `remove_table_hourly_charge`, `set_table_occupied_at` | `0036` — new |

All tables use `uuid` primary keys (`gen_random_uuid()`), `NUMERIC` for every monetary
column, and `created_at`/`updated_at timestamptz` columns kept current by the shared
`set_updated_at()` trigger. Multi-tenancy is enforced throughout via `restaurant_id`
(see [DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md) and
[RLS_POLICIES.md](./RLS_POLICIES.md)).

## Enums (`0001_extensions_and_helpers.sql`, `0006`, `0007`, `0010`, `0011`, `0013`, `0021`, `0022`, `0029`)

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
| `notification_type` | `NEW_ORDER`, `ORDER_READY`, `ORDER_SERVED`, `BILL_REQUESTED`, `LOW_STOCK`, `PAYMENT_RECORDED`, `GENERAL`, `CUSTOMER_ORDER_REQUEST` (added `0013`), `NEW_BOOKING` (added `0021`), `HOLD_EXPIRED` (added `0029`, used starting `0030`) |
| `customer_order_request_status` | `PENDING`, `APPROVED`, `REJECTED` (added `0013`) |
| `room_type` | `ROOM_WITH_KITCHEN`, `ROOM_ONLY` (added `0022`) |
| `booking_status` | `PENDING`, `CONFIRMED`, `CHECKED_IN`, `CHECKED_OUT`, `CANCELLED` (added `0022`) |
| `gateway_payment_intent_status` | `INITIATED`, `VERIFIED`, `FAILED`, `EXPIRED` (added `0039`) |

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
  `hourly_table_charge_enabled` (`boolean`, default `false`, added `0036`) gates the
  per-hour table occupancy charge feature — see
  [Per-hour table occupancy charge](#per-hour-table-occupancy-charge-0036_table_hourly_chargesql)
  below. `hotel_module_enabled` / `restaurant_module_enabled` (`boolean`, both
  default `true`, added `0037`) are module toggles — see
  [Module toggles](#module-toggles-0037_module_togglessql) below.

## Signup access control (`0035_signup_access_code.sql`)

- **signup_codes** — `id uuid` primary key, `code text` (`unique`, not null),
  `is_active boolean` (default `true`), `created_at timestamptz`. Seeded with a
  single row (`code = 'Create Business'`). RLS is enabled with **zero
  policies** — not even a SELECT — so this table is unreadable/unwritable by
  both `anon` and `authenticated` via PostgREST; the only code path that reads
  it is the `SECURITY DEFINER` check inside `create_restaurant_and_admin` (see
  [RLS_POLICIES.md](./RLS_POLICIES.md)). There is no RPC to manage codes from
  the client yet — rotating/adding a code is a manual `insert`/`update` against
  this table via the Supabase SQL editor or service-role access.
- **create_restaurant_and_admin** — now requires a new parameter,
  `p_signup_code text` (no default; declared as the 3rd parameter, pushing the
  defaulted `p_phone` to 4th — see below for why), checked with
  `exists (select 1 from signup_codes where code = p_signup_code and is_active)`
  right after the existing "already has a profile"/"no authenticated user"
  guards and before any insert. See the note under
  [Current authoritative definition of each repeatedly-redefined RPC](#current-authoritative-definition-of-each-repeatedly-redefined-rpc)
  for why `p_signup_code` is declared *before* the defaulted `p_phone` rather
  than appended last.

## Tables & menu (`0003_tables_menu.sql`, `qr_token` added in `0013`)

- **restaurant_tables** — floor tables. `(restaurant_id, table_number)` unique.
  `status` is one of `table_status`. `qr_token` (text, unique, defaults to a random
  16-byte hex string) is the table's "credential" for QR self-ordering — the public
  ordering URL is `/order/{table_id}/{qr_token}`. Rotating it (Admin's "Regenerate"
  button, backed by `regenerate_table_qr_token()`) immediately invalidates any
  previously printed code for that table. `occupied_at` (nullable `timestamptz`,
  added `0036`) is stamped/cleared by the `set_table_occupied_at` trigger on every
  `status`-changing update — see
  [Per-hour table occupancy charge](#per-hour-table-occupancy-charge-0036_table_hourly_chargesql)
  below.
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
  `customer_id` (nullable FK → `customers`, `on delete set null`, added `0033`) links
  the order to a returning-customer profile when a phone number was captured — see
  [Customer loyalty / repeat visits](#customer-loyalty--repeat-visits-0033_customerssql-0034_customer_visit_linkingsql).
  `hourly_rate` / `hourly_occupied_hours` / `hourly_charge_amount` (all nullable,
  added `0036`) hold the per-hour table occupancy charge, if one was applied — see
  [Per-hour table occupancy charge](#per-hour-table-occupancy-charge-0036_table_hourly_chargesql)
  below.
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
  historical invoice. `hourly_rate_snapshot` / `hourly_occupied_hours_snapshot` /
  `hourly_charge_amount_snapshot` (all nullable, added `0036`) freeze the order's
  per-hour table occupancy charge the same way — see
  [Per-hour table occupancy charge](#per-hour-table-occupancy-charge-0036_table_hourly_chargesql)
  below.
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
  `cancelled_at`/`cancellation_reason` set on cancellation. `customer_id` (nullable
  FK → `customers`, `on delete set null`, added `0033`) links the booking to the same
  returning-customer profile a restaurant order for the same phone number would use —
  see [Customer loyalty / repeat visits](#customer-loyalty--repeat-visits-0033_customerssql-0034_customer_visit_linkingsql).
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

## Customer loyalty / repeat visits (`0033_customers.sql`, `0034_customer_visit_linking.sql`)

Before `0033` there was no customer-identity concept anywhere in this schema:
`orders.customer_name` is free text (no phone/email, so two different walk-in
"Ram"s are indistinguishable), and `room_bookings.guest_phone` is per-booking, not a
reusable profile. `customers` unifies both into one record keyed by phone, shared
across the restaurant and hotel lines of business. Scope is deliberately **visit
history only** — nothing here feeds discount eligibility; staff still pick a
discount by hand exactly as before.

- **customers** — one row per `(restaurant_id, phone)` (unique constraint; `phone`
  is required and non-blank, `name`/`email` are optional). `visit_count` and
  `total_spent` are maintained incrementally by the helpers below, never
  recomputed from scratch. `first_seen_at` is set once on insert; `last_visit_at`
  bumps on every visit.
- **`upsert_customer_visit(restaurant_id, phone, name?)`** — the one place a
  `customers` row is created or incremented. A blank phone is a no-op (returns
  `null`) rather than an error, since phone capture is optional everywhere it's
  offered. On conflict, `visit_count` increments, `last_visit_at` resets to `now()`,
  and `name` is only filled in if it was previously null (`coalesce(customers.name,
  excluded.name)`) — a later blank/different name entry can never clobber a known
  one. Internal helper, no client grant; only called from inside the
  `SECURITY DEFINER` functions below.
- **`add_customer_spend(customer_id, amount)`** — no-op if either argument is
  null or `amount <= 0`; otherwise adds `amount` to `total_spent`. Same
  internal-only status as `upsert_customer_visit`.
- **`link_order_to_customer(order_id, customer_phone, customer_name?)`** — the one
  **client-facing** new RPC (`authenticated` only, SERVICE/RESTRODESK/ADMIN).
  Used instead of adding a phone parameter to `create_order_with_items` itself, so
  that function's signature never changes: staff create the order first, then link
  it to a customer as a second, non-blocking step if a phone was entered.
- **Where visits get recorded**, all via body-only edits in `0034` (no signature
  changes except `submit_customer_order_request`, see below):
  - `create_room_booking` — links the new booking to a customer at insert time.
  - `approve_customer_order_request` — a QR self-order only counts as a visit once
    it resolves to an actual order (a request can still be rejected), guarded by
    `and customer_id is null` so approving a second request against an
    already-linked order never relinks it to a different customer.
  - `record_payment` / `record_room_booking_payment` — credit `add_customer_spend`
    for the order's/booking's linked customer (if any) on every payment recorded,
    not just the one that completes it.
- **`submit_customer_order_request`** is the one function in this entire schema
  whose parameter list changed. Postgres identifies a function by name *and* full
  parameter type list, so `create or replace function` cannot add a trailing
  parameter — it creates a second, overloaded function instead of replacing the
  first, which would leave both signatures live and any call using only the
  original arguments ambiguous. `0034` instead does
  `drop function ... ; create function ... (..., p_customer_phone text default
  null); grant execute ... to anon;` explicitly, re-deriving the exact prior
  signature/grant from `0023` before dropping it. Every other function touched by
  `0033`/`0034` keeps its signature byte-identical — body-only changes, no drop, no
  re-grant.
- New nullable columns: `orders.customer_id`, `room_bookings.customer_id` (both FK
  → `customers`, `on delete set null`), `customer_order_requests.customer_phone`
  (plain text, not yet linked to a customer — see `approve_customer_order_request`
  above for why).

## Per-hour table occupancy charge (`0036_table_hourly_charge.sql`)

An opt-in feature, off by default, that lets staff add a time-based charge to a
dine-in order based on how long its table has been `OCCUPIED`, priced off an
admin-managed list of preset rates.

- **restaurant_settings.hourly_table_charge_enabled** — `boolean not null
  default false`. Must be `true` before `apply_table_hourly_charge` will add a
  charge to any order in that restaurant.
- **table_hourly_rates** — one row per `(restaurant_id, rate)` preset (e.g.
  `100.00`, `150.00`); `rate numeric(10, 2)` must be `> 0`. Purely a UI
  convenience list for staff to pick from — `apply_table_hourly_charge` itself
  accepts any positive `p_hourly_rate`, it doesn't validate the value against
  this table. ADMIN manages the list (insert/delete; no update — remove and
  re-add instead); SERVICE/RESTRODESK/ADMIN can read it to price a charge at
  billing time. See [RLS_POLICIES.md](./RLS_POLICIES.md).
- **restaurant_tables.occupied_at** — nullable `timestamptz`, stamped the
  instant a table's `status` transitions *into* `OCCUPIED` and cleared the
  instant it transitions to anything else, by a new `BEFORE UPDATE` trigger,
  `set_table_occupied_at` (a fresh trigger function, not a reuse of
  `set_updated_at`). This fires on **every** status-changing update to
  `restaurant_tables` — regardless of which RPC (`create_order_with_items`,
  `resume_held_order`, `merge_tables`, `transfer_order_table`, a raw ADMIN
  table correction, ...) performs it — so occupancy tracking can never drift
  out of sync with `status` the way logic duplicated inside just one RPC
  could.
- **orders.hourly_rate** / **hourly_occupied_hours** / **hourly_charge_amount**
  — all nullable, populated together by `apply_table_hourly_charge` and
  cleared together by `remove_table_hourly_charge`. `hourly_occupied_hours` is
  exact fractional hours (`extract(epoch from (now() - occupied_at)) /
  3600.0`, rounded to 2 decimal places); `hourly_charge_amount` is `rate ×
  hours`, also rounded to 2 decimal places.
- **`apply_table_hourly_charge(p_order_id, p_hourly_rate)`** / **`remove_table_hourly_charge(p_order_id)`**
  — SERVICE/RESTRODESK/ADMIN. See
  [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for the full parameter/error
  list.
- **`recompute_order_totals`** — redefined to add `coalesce(orders.hourly_charge_amount,
  0)` into a new `v_taxable_base` (`subtotal + hourly_charge_amount`), then
  compute `service_charge`/`tax_amount`/`total_amount` off that base instead
  of off `subtotal` alone. `orders.subtotal` itself is **not** redefined — it
  still means items-only, matching every other reader of that column (reports,
  the invoice snapshot, etc.).
- **invoices.hourly_rate_snapshot** / **hourly_occupied_hours_snapshot** /
  **hourly_charge_amount_snapshot** — nullable, frozen copies of the order's
  three hourly columns at invoice-generation time, same immutable-snapshot
  treatment `generate_invoice` already gives every other monetary field.

## Module toggles (`0037_module_toggles.sql`)

This is a combined restaurant + hotel management product, and not every tenant
runs both halves. `restaurant_settings` carries two independent feature-flag
columns letting a tenant disable the half it doesn't use:

- **restaurant_settings.hotel_module_enabled** — `boolean not null default
  true`.
- **restaurant_settings.restaurant_module_enabled** — `boolean not null
  default true`.

Both default `true`, so every existing restaurant (and any new signup via
`create_restaurant_and_admin`, which inserts only `restaurant_id` into
`restaurant_settings` and lets every other column take its column default)
keeps running both modules exactly as before until an ADMIN opts out of one.
No new RLS policy was needed — the existing `restaurant_settings_select`/
`restaurant_settings_update` policies already scope by `restaurant_id` via
`is_active_staff` and cover any column on the table, these two included. See
[RLS_POLICIES.md](./RLS_POLICIES.md).

`0037` only added the flags; it did not yet change any RPC to enforce them.

**Update (`0038_module_toggle_enforcement.sql`):** `create_room_booking` now
enforces `hotel_module_enabled` — it raises an exception (`'The hotel module
is not enabled for this restaurant'`) right after looking up the room, before
any date/guest-field validation, if that room's restaurant has the flag set
to `false`. This is the actual enforcement boundary; the frontend hiding the
booking UI when the module is off is UX only. `get_public_hotel_info()` now
also exposes both `hotel_module_enabled` and `restaurant_module_enabled` in
its returned jsonb, read from `restaurant_settings` (which the function can
do despite that table's staff-only RLS, since it runs `SECURITY DEFINER`),
so the public site has a way to learn these flags at all — nothing else on
`restaurant_settings` is exposed this way. `restaurant_module_enabled` still
has no enforcing RPC yet; that remains for a later migration.

### What changed after `0038`

- **`0039_payment_gateway_integration.sql`** — payment-gateway support (eSewa/
  Khalti; bank transfer needs no schema, it's already just a `payment_method`
  value) for both the public hotel booking site and the restaurant QR
  self-order flow. See the dedicated
  [Payment gateway integration](#payment-gateway-integration-0039_payment_gateway_integrationsql)
  section below.

See [RLS_POLICIES.md](./RLS_POLICIES.md) for who can read/write each table, and
[DATABASE_SETUP.md](./DATABASE_SETUP.md) for how to stand this schema up on a real
Supabase project.

## Payment gateway integration (`0039_payment_gateway_integration.sql`)

Lets a guest pay a hotel booking or a restaurant QR self-order's invoice online
(eSewa/Khalti) instead of only in person. No change to the `payment_method`
enum — it already has `ESEWA`/`KHALTI`/`BANK_TRANSFER`/`CASH`/`CARD`/`OTHER`
(`0001`). The design mirrors this schema's existing anon-ownership-token
pattern (`request_token`, `booking_reference` + `guest_phone`) rather than
inventing a new one, and adds a brand-new trust boundary: two RPCs reachable
**only by the `service_role`**, called from the `gateway-payment-initiate`/
`gateway-payment-verify` Edge Functions, which talk to the gateway
server-to-server and hold the service-role key — never from the browser
client directly.

- **`gateway_payment_intent_status`** — new enum, `('INITIATED', 'VERIFIED',
  'FAILED', 'EXPIRED')`. `EXPIRED` isn't set by anything yet (no scheduled
  sweep exists for stale intents in this migration, unlike `HOLD_EXPIRED`'s
  `notify_expired_holds()`); it's reserved for a future one.
- **`room_booking_payments.gateway_transaction_id`** / **`payments.gateway_transaction_id`**
  — nullable `text`, each with a partial unique index on
  `(restaurant_id, gateway_transaction_id) where gateway_transaction_id is not
  null`, so the same gateway receipt can never be recorded twice within a
  restaurant.
- **`orders.customer_payment_token`** — nullable `text`, unique (partial index
  `where customer_payment_token is not null`). The restaurant-side equivalent
  of `room_bookings.guest_phone`/`booking_reference`: the QR-ordering
  customer's browser's proof that it's allowed to pay *this* order's invoice
  online. Minted by `get_customer_order_request_status()` (see below) the
  first time it's polled after the linked order reaches
  `BILL_REQUESTED`/`COMPLETED` — never by any RPC the browser calls directly.
- **`room_booking_payment_intents`** — one row per gateway checkout attempt
  against a booking: `restaurant_id`, `booking_id` (→ `room_bookings`, `on
  delete cascade`), `gateway` (`payment_method`, checked to be `ESEWA` or
  `KHALTI`), `amount`, `status` (`gateway_payment_intent_status`,
  default `INITIATED`), `merchant_txn_id` (unique, server-generated — what the
  gateway echoes back on redirect), `gateway_transaction_id`,
  `failure_reason`, `created_booking_payment_id` (→ `room_booking_payments`,
  `on delete set null`, filled in once `VERIFIED`), `initiated_at`,
  `verified_at`. RLS enabled; the only policy is a `select` for `authenticated`
  staff (`HOTELDESK`/`OWNER`/`ADMIN`) — no insert/update/delete policy for
  anyone, since every write goes through the service-role-only RPCs below.
- **`order_payment_intents`** — the restaurant-order mirror of the above:
  `order_id` (→ `orders`, `on delete cascade`) instead of `booking_id`,
  `created_payment_id` (→ `payments`, `on delete set null`) instead of
  `created_booking_payment_id`, otherwise identical shape. `select` policy for
  `authenticated` staff (`RESTRODESK`/`OWNER`/`ADMIN`).
- **`create_gateway_payment_intent(p_domain, p_ownership_key, p_gateway,
  p_booking_id?, p_order_id?, p_amount?)`** — **`service_role` only**
  (`revoke`d from `public`/`anon`/`authenticated`, `grant`ed only to
  `service_role`); since only a trusted Edge Function holding the
  service-role key can reach it at all, the grant itself is this function's
  authorization check, unlike every other `SECURITY DEFINER` RPC in this
  schema which re-derives the caller's role via `is_active_staff`. Validates
  `p_gateway` is `ESEWA`/`KHALTI` and `p_domain` is `hotel_booking`/
  `restaurant_order`, then: for `hotel_booking`, looks up the booking by
  `p_booking_id`, checks `p_ownership_key` against `guest_phone` (one generic
  error for either "not found" or "phone mismatch," so neither case leaks
  which failed), and computes the amount still owed fresh from
  `room_booking_payments` (never trusts `p_amount`); for `restaurant_order`,
  looks up the order by `p_order_id`, checks `p_ownership_key` against
  `orders.customer_payment_token`, finds its invoice (raising `'No invoice yet
  for this order'` if none exists yet), and computes the amount still owed
  fresh from `payments`. Either way, inserts an `INITIATED` intent row with a
  fresh `merchant_txn_id`, writes a `GATEWAY_PAYMENT_INITIATED` audit log
  entry, and returns `{intent_id, merchant_txn_id, gateway, amount,
  restaurant_id}` for the Edge Function to build the gateway redirect URL.
  Note: the parameter order isn't the domain/booking/order/ownership/gateway/
  amount order you might expect from reading the feature request top to
  bottom — Postgres requires every parameter after one with a `default` to
  also have a `default`, so the three required parameters
  (`p_domain`, `p_ownership_key`, `p_gateway`) are declared first and the
  three optional ones (`p_booking_id`, `p_order_id`, `p_amount`) last (the
  same constraint documented for `create_restaurant_and_admin` in `0035`).
  Invisible to the caller either way, since the Edge Function dispatches by
  named parameters.
- **`verify_and_record_gateway_payment(p_domain, p_intent_id, p_gateway_status,
  p_gateway_transaction_id?, p_failure_reason?)`** — **`service_role` only**,
  same revoke/grant shape as above. Called only after the Edge Function has
  independently verified the gateway's callback/receipt server-to-server;
  `p_gateway_status` (`'SUCCESS'`/`'FAILED'`) is what that Edge Function
  concluded, not a raw passthrough of anything the browser sent. Idempotent:
  looks the intent up by `p_intent_id` `for update` and, if already
  `VERIFIED`, returns the prior result immediately rather than re-processing
  — the same "look up and short-circuit" shape `record_payment` uses for its
  own idempotency key, just keyed by the intent id, which is then passed
  straight through as `create_idempotency_key` on the real payment insert. On
  `'FAILED'`, flips the intent to `FAILED` with `failure_reason` and writes a
  `GATEWAY_PAYMENT_FAILED` audit log entry. On `'SUCCESS'`: for
  `hotel_booking`, re-derives the booking fresh (never trusts the intent's
  stored amount alone — re-sums `room_booking_payments` and raises if the
  intent's amount would now exceed the remaining balance), inserts a
  `room_booking_payments` row (`method` = the intent's gateway,
  `reference_number`/`gateway_transaction_id` = `p_gateway_transaction_id`,
  `received_by` = `null`, `create_idempotency_key` = `p_intent_id`), flips
  `room_bookings.payment_status` exactly as `record_room_booking_payment`
  does, credits `add_customer_spend`, and marks the intent `VERIFIED`; for
  `restaurant_order`, duplicates `record_payment`'s entire current (`0034`)
  body after its own payment insert — invoice/order status flip, inventory
  deduction via `deduct_inventory_for_order` once fully paid, the
  `PAYMENT_RECORDED` notification, `add_customer_spend` — against a payment
  row inserted the same way. Writes a `GATEWAY_PAYMENT_VERIFIED` audit log
  entry either way and returns `{success: true, payment_id}` (or `{success:
  false}` on the `FAILED` path).
- **`get_customer_order_request_status`** — body-only change (signature
  unchanged since `0016`: `(p_request_id uuid, p_request_token text)`). Once
  the linked order's status reaches `BILL_REQUESTED`/`COMPLETED`, mints
  `orders.customer_payment_token` the first time this is polled after that
  point (the `select` on `orders` is now `for update` so a concurrent poll
  can't mint two tokens for the same order) and returns it as `payment_token`
  in the response jsonb (`null` if the order hasn't reached that state yet, or
  if the request has no linked order at all — a `REJECTED`/still-`PENDING`
  request, exactly as before). Every other existing field/behavior is
  unchanged.
- **`get_order_bill_for_payment(p_order_id, p_payment_token)`** — new `anon`,
  rate-limited (60 calls/60s, keyed by `p_order_id`) RPC backing the
  customer's online-payment page. Validates `p_payment_token` against
  `orders.customer_payment_token` (generic error on mismatch, same pattern as
  every other anon ownership check in this schema). Returns
  `{status: 'AWAITING_INVOICE'}` if no invoice exists yet for the order, else
  `{status, invoice_id, invoice_number, total_amount, amount_paid,
  balance_due, order_status}` (`status`/`order_status` are the invoice's
  `payment_status`/the order's `order_status`, `amount_paid` is a fresh sum of
  `payments.amount` for that invoice).
