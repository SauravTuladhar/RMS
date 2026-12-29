# Row Level Security Policies

Source of truth: `supabase/migrations/0008_rls_policies.sql` and the RPCs in
`0009_rpc_functions.sql`, extended by `0010` (hold/merge/transfer/force-close),
`0011` (adds the `FRONTDESK` role everywhere `WAITER` was allow-listed for an
operational — non-setup, non-billing — action), `0012` (lets a `RESERVED` table be
seated the same way an `AVAILABLE` one is), `0013` (QR self-ordering — see
[the anonymous access section](#anonymous-access-qr-self-ordering) below), `0014`
(reconciles production drift in `0011`-`0013`), `0015` (extends FRONTDESK to
Billing/Inventory/Expenses), `0016` (adds rate limiting to the three RPCs granted
to `anon`), `0021`/`0022` (the hotel module — see
[the hotel section](#hotel-module-rooms--room_bookings) and
[the hotel anonymous access section](#anonymous-access-hotel-booking-site) below),
`0023` (renames `WAITER`→`SERVICE` and `FRONTDESK`→`RESTRODESK` everywhere below,
and rewrites `discounts_select`/`discounts_write`), `0025` (merges `OWNER` into
`ADMIN` — see the note at the end of this document), `0028` (restricts
`apply_order_discount` to RESTRODESK/ADMIN, `requires_authorization` to ADMIN —
an RPC-level check, not a `discounts_select`/`discounts_write` policy change), `0032`
(`get_public_menu`, a second anon-read path onto menu data alongside the direct
`anon` SELECT policies from `0013`), `0033`/`0034` (the `customers` table and
its RLS — see [the customer loyalty section](#customer-loyalty-customers) below),
`0035` (the `signup_codes` table — see
[the signup access control section](#signup-access-control-signup_codes) below),
`0036` (the `table_hourly_rates` table — see
[the per-hour table occupancy charge section](#per-hour-table-occupancy-charge-table_hourly_rates)
below), and `0039` (the `room_booking_payment_intents`/`order_payment_intents`
tables, plus a brand-new `service_role`-only trust boundary — see
[the payment gateway section](#payment-gateway-room_booking_payment_intents--order_payment_intents)
below).
This document explains the *why* behind each policy group — see
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#what-changed-after-0013) for what each of
those later migrations actually changed. **Role names below are the current,
post-`0023`/`0025` ones** (`SERVICE`, `RESTRODESK`, `ADMIN`, `HOTELDESK`) unless a
sentence is explicitly talking about the pre-rename history.

## The core principle

**Client-supplied role claims are never trusted.** Every policy re-derives the
caller's role and restaurant membership from `public.profiles` (keyed by `auth.uid()`),
via these `SECURITY DEFINER`, `STABLE` helpers:

- `public.is_active_staff(restaurant_id, roles[])` — true if the caller is an active
  profile in that restaurant, optionally restricted to a set of roles.
- `public.current_restaurant_id()` / `public.current_role()` — convenience lookups
  used inside the RPCs.

Being `SECURITY DEFINER`, these helpers run with their owner's privileges, so looking
up a user's own role is itself immune to the RLS it's used to implement (no circular
dependency).

## Why writes mostly funnel through RPCs, not table policies

For `orders`, `order_batches`, and `order_items`, **SERVICE, RESTRODESK, and CHEF get
SELECT only** at the table level — no direct INSERT/UPDATE grant. Every state-changing
action they take (submit an order, add items, progress an item's status, request a
bill) goes through a `SECURITY DEFINER` RPC in `0009_rpc_functions.sql`. Those RPCs:

1. Run with the table owner's privileges, so they are **not** subject to the
   SERVICE/RESTRODESK/CHEF-excluding table policies above — RLS isn't in their way.
2. Do their own explicit authorization check at the top (`is_active_staff(...)`),
   so bypassing RLS does not mean bypassing authorization.
3. Centralize every validation rule (legal status transitions, price lookups,
   idempotency, table availability) in one auditable place instead of splitting it
   between RLS policies and client-side logic, which is exactly what spec sections 18
   and 20 ask for ("never trust role info from the client", "use idempotency for
   financial/order operations").

ADMIN keeps a direct table-level write grant on these three tables (for
corrections via the admin dashboard), in addition to being able to call every RPC.
(Historically this was `OWNER/ADMIN`; `0025` merged `OWNER` into `ADMIN`.)

The one exception is `order_items.status`: a defense-in-depth trigger
(`order_items_protect_fields`) additionally guarantees that even if a CHEF-attributed
update reaches the table (e.g. a future direct policy change), only `status` can
change — price, quantity, name, and which order/batch it belongs to cannot.

## Per-table summary

| Table | SELECT | INSERT/UPDATE/DELETE |
|---|---|---|
| `restaurants` | any active staff of that restaurant | ADMIN update only; created via `create_restaurant_and_admin()` RPC (formerly `create_restaurant_and_owner()`, pre-`0025`), never a raw insert |
| `profiles` | self, or ADMIN of the same restaurant (RESTRODESK also gets a same-restaurant SELECT, added `0019`) | self may update own non-sensitive fields; only ADMIN may change `role`/`restaurant_id`/`is_active` (enforced by the `profiles_prevent_privilege_escalation` trigger, which blocks even a self-update of those columns) |
| `restaurant_settings` | any active staff (service cart needs the tax %, and since `0036` the `hourly_table_charge_enabled` flag) | ADMIN only. The `hotel_module_enabled`/`restaurant_module_enabled` toggle columns added by `0037` need no new policy — the existing table-level `restaurant_settings_select`/`restaurant_settings_update` policies already cover every column on this table. Since `0038`, `get_public_hotel_info()` (`SECURITY DEFINER`, granted to `anon`) reads this table's `hotel_module_enabled`/`restaurant_module_enabled` columns directly, bypassing this staff-only SELECT policy the same way every other `SECURITY DEFINER` RPC in this file bypasses the table policy it sits in front of — it still only ever returns those two booleans, nothing else from the row |
| `restaurant_tables` | any active staff; `anon` may read via `resolve_table_by_qr()`'s own token check (not RLS) | ADMIN direct (incl. table setup — create/edit/archive — which SERVICE/RESTRODESK never get); SERVICE/RESTRODESK change status only via the order RPCs (`create_order_with_items`, `close_table`, `hold_order_and_release_table`, `resume_held_order`, `merge_tables`, `transfer_order_table`). `occupied_at` (added `0036`) is maintained only by the `set_table_occupied_at` trigger, never written directly by any RPC or policy |
| `table_hourly_rates` | SERVICE/RESTRODESK/ADMIN (`table_hourly_rates_select`, added `0036` — staff need to read presets at billing time) | ADMIN only (`table_hourly_rates_write`, insert/delete — no update needed, since the preset's `rate` is its own identity) |
| `menu_categories` / `menu_items` / `menu_item_variants` / `menu_item_addons` | any active staff; **also `anon`**, restricted to `is_active`/`is_available`/not-archived rows (added `0013`, for the QR self-order menu — see below) | ADMIN only — service staff/chefs/restrodesk can never touch prices, confirming spec section 18 |
| `orders` / `order_batches` / `order_items` | any active staff (restaurant-wide, for kitchen/floor coverage) | ADMIN direct; SERVICE/RESTRODESK/CHEF via RPCs only (see above). `force_close_order` (manager write-off) stays ADMIN-only |
| `order_item_status_history` / `order_status_history` | any active staff | nobody — populated only by the `AFTER UPDATE` triggers |
| `discounts` | SERVICE/RESTRODESK/ADMIN (table-level SELECT, unchanged since `0023`) | RESTRODESK/ADMIN only at the table level (define/edit, `discounts_write`). *Applying* a discount to an order is a separate RPC-level check inside `apply_order_discount`, tightened by `0028` to RESTRODESK/ADMIN only (SERVICE can still see the discount list via SELECT, but can no longer apply one); a discount flagged `requires_authorization` additionally requires ADMIN |
| `customers` | SERVICE/RESTRODESK/ADMIN/HOTELDESK (`customers_select`, added `0033`) | RESTRODESK/ADMIN/HOTELDESK (`customers_write`, for manual name/email correction on the admin Customers page) — SERVICE gets read-only. The three functions that actually create/update rows (`upsert_customer_visit`, `add_customer_spend`, and the row-creating path inside `link_order_to_customer`/`create_room_booking`/`approve_customer_order_request`) are all `SECURITY DEFINER`, so they bypass `customers_write` the same way the order RPCs bypass the `orders` table policy — see [the customer loyalty section](#customer-loyalty-customers) below |
| `invoices` / `invoice_items` / `payments` / `payment_refunds` | **ADMIN/RESTRODESK** (RESTRODESK added `0015` for cashier/billing duties) | ADMIN/RESTRODESK only, mostly via `generate_invoice`/`record_payment`/`process_refund`. CHEF and SERVICE have **no access at all**, per spec section 18 |
| `notifications` | recipient (`recipient_id = self`) or broadcast to the caller's role | recipients may mark their own notification read; creation is RPC/trigger-only |
| `customer_order_requests` | SERVICE/RESTRODESK/ADMIN (restaurant-wide) | **nobody, at the table level** — not even ADMIN; every write is via `submit_customer_order_request()` (anon), `approve_customer_order_request()`/`reject_customer_order_request()` (staff) |
| `inventory_ingredients` / `suppliers` / `purchases` / `recipes` | RESTRODESK/ADMIN (RESTRODESK added `0015`) | RESTRODESK/ADMIN |
| `inventory_transactions` | RESTRODESK/ADMIN | system only, via `deduct_inventory_for_order()` |
| `expenses` | RESTRODESK/ADMIN (RESTRODESK added `0015`) | RESTRODESK/ADMIN |
| `audit_logs` | ADMIN only | system only, via `write_audit_log()` |
| `rooms` / `room_bookings` / `room_booking_payments` | HOTELDESK/ADMIN (single combined `..._all` policy per table, added `0022`) | HOTELDESK/ADMIN direct (no RPC indirection needed for staff reads/writes — see below) |
| `signup_codes` | **nobody** — RLS enabled, zero policies (added `0035`) | **nobody** — only read, never written, from inside the `SECURITY DEFINER` `create_restaurant_and_admin()` function; see below |
| `room_booking_payment_intents` | HOTELDESK/ADMIN (`room_booking_payment_intents_select`, added `0039`) | **nobody** at the table level, not even ADMIN — every write is via `create_gateway_payment_intent()`/`verify_and_record_gateway_payment()`, both `service_role` only (no `anon`/`authenticated` grant at all) |
| `order_payment_intents` | RESTRODESK/ADMIN (`order_payment_intents_select`, added `0039`) | same as above — `service_role`-only RPC writes, no table-level grant to any staff role |

## Defense-in-depth triggers (beyond row visibility)

- **`profiles_prevent_privilege_escalation`** — blocks any change to `role`,
  `restaurant_id`, or `is_active` unless the actor is an active ADMIN of that
  restaurant. Without this, the `profiles_update_self` policy (which lets a user edit
  their *own* row for legitimate reasons like changing their phone number) would also
  let them silently promote themselves to ADMIN.
- **`order_items_protect_fields`** — a CHEF-attributed update may only ever change
  `status`.
- **`orders_prevent_terminal_status_change`** — once an order is `COMPLETED` or
  `CANCELLED`, its status can never change again (checked before every update,
  including from within the RPCs — none of them ever attempt to leave a terminal
  state, so this never collides with legitimate traffic).

## Anonymous access (QR self-ordering)

`0013_customer_qr_ordering.sql` is the first place this app grants anything to the
`anon` Postgres role (an unauthenticated customer scanning a table's QR code — no
`auth.uid()`, no `profiles` row). The design keeps that surface as small and
auditable as possible:

- **Reads**: one additive, narrowly-scoped `anon` SELECT policy per menu table
  (`menu_categories`/`menu_items`/`menu_item_variants`/`menu_item_addons`), limited to
  `is_active`/`is_available` and not-archived rows. This is deliberately *not*
  further scoped to "only the restaurant behind this QR code" — menu content (names,
  prices) isn't sensitive, so a public menu-read endpoint for any restaurant is an
  acceptable simplification. These policies are additive to, and don't replace, the
  staff-only ones above (permissive RLS policies OR together). `0032` added a
  second, RPC-mediated path onto the same data (`get_public_menu()`, used by the
  public `/menu` page) rather than a new table policy — both coexist; which one a
  given page uses is just which was simpler to wire up for that surface.
- **Writes**: zero direct `anon` RLS grants on any table, anywhere — not even on
  `customer_order_requests`, the table the customer's own submission ends up in.
  Every anonymous interaction goes through a `SECURITY DEFINER` RPC that does its own
  validation instead of relying on RLS:
  - `resolve_table_by_qr(table_id, qr_token)` and `submit_customer_order_request(...)`
    both check `qr_token` against `restaurant_tables.qr_token` before doing anything —
    this is the "table credential." A wrong or stale token (e.g. after
    `regenerate_table_qr_token()`) raises an error, same as a 404 would.
  - `get_customer_order_request_status(request_id, request_token)` additionally
    requires `request_token`, generated fresh per submission — the id alone doesn't
    work, so one customer can never poll another's request. Since `0039`, once
    the linked order reaches `BILL_REQUESTED`/`COMPLETED`, this same call also
    mints `orders.customer_payment_token` — a second, independent credential
    (not derived from `request_token`) that the customer's browser then uses
    to call `get_order_bill_for_payment(order_id, payment_token)` directly,
    without needing the original request/token pair again. Both tokens are
    random, server-generated, and checked by exact match — guessing one from
    the other isn't possible.
  - `approve_customer_order_request()` / `reject_customer_order_request()` are
    `authenticated`-only (never granted to `anon`) and still do their own
    `is_active_staff(restaurant_id, ['SERVICE','RESTRODESK','ADMIN'])` check —
    exactly the existing "RPC does its own authorization, RLS isn't the only gate"
    pattern used everywhere else in this file.

## Hotel module (`rooms` / `room_bookings`)

`0021_hoteldesk_role_and_booking_enum.sql` adds the `HOTELDESK` role;
`0022_hotel_rooms_and_bookings.sql` adds the tables and policies. Unlike the
order/invoice tables above, staff access to `rooms`, `room_bookings`, and
`room_booking_payments` is a **direct table-level grant**, not funneled through
RPCs — there's no equivalent need to centralize validation for simple CRUD on a
room or a booking's status, the way there is for financial/order invariants:

- `rooms_all`, `room_bookings_all`, `room_booking_payments_all` — each
  `for all to authenticated using/with check is_active_staff(restaurant_id,
  ['HOTELDESK','ADMIN'])`. One combined policy per table (not split
  read/write like `discounts` or `invoices`) since there's no "apply but don't
  define" distinction to make here — HotelDesk owns the whole booking lifecycle.
- The five **staff RPCs** (`confirm_room_booking`, `cancel_room_booking`,
  `check_in_room_booking`, `check_out_room_booking`, `record_room_booking_payment`)
  exist to enforce *status-transition* invariants (e.g. only a `CONFIRMED` booking
  can be checked in) and payment idempotency/balance-capping — not to gate table
  access, which the direct RLS grant above already covers. Each still does its own
  `is_active_staff` check regardless, consistent with every other RPC in this file.

## Anonymous access (hotel booking site)

`0022_hotel_rooms_and_bookings.sql` is the second place (after `0013`'s QR
ordering) this app grants anything to `anon`, and follows the identical design:
zero direct `anon` RLS grants on `rooms`/`room_bookings`/`room_booking_payments` —
every anonymous interaction goes through a rate-limited `SECURITY DEFINER` RPC:

- `get_public_hotel_info()` — reads the one active restaurant's public info plus
  its active rooms; no restaurant-scoping parameter at all (single-property
  deployment assumption, same simplification the public menu-read policies make).
  Since `0038`, also reads that restaurant's `restaurant_settings` row (staff-only
  under `restaurant_settings_select`, bypassed here since the function is
  `SECURITY DEFINER`) to return `hotel_module_enabled`/`restaurant_module_enabled`
  — nothing else from that table is exposed this way.
- `check_room_availability(room_id, check_in, check_out)` — read-only overlap
  check, no write.
- `create_room_booking(...)` — the only anonymous write path onto
  `room_bookings`; validates dates, guest fields, capacity, and date-range overlap
  itself before inserting a `PENDING` row and notifying `HOTELDESK`/`ADMIN`. Since
  `0038`, the very first check (right after the room lookup) is that the room's
  restaurant has `hotel_module_enabled` — if not, it raises before any of the
  other validation runs, mirroring the `hourly_table_charge_enabled` check inside
  `apply_table_hourly_charge` (`0036`).
- `get_room_booking_status(booking_reference, guest_phone)` — requires **both**
  the reference and the exact phone number given at booking time, so knowing (or
  guessing) the reference alone isn't enough to see someone else's booking — the
  hotel equivalent of QR ordering's `request_token` gate.
- All four are rate-limited via the same `enforce_rate_limit()` added in `0016`,
  keyed by room id / restaurant / booking reference as appropriate — see
  [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for the exact limits.

## Customer loyalty (`customers`)

`0033_customers.sql` adds `customers` and two policies, following the exact
split/combined pattern used elsewhere in this file:

- `customers_select` — any active staff (SERVICE/RESTRODESK/ADMIN/HOTELDESK) of the
  restaurant, since visit history is useful read context on both the restaurant and
  hotel sides.
- `customers_write` — RESTRODESK/ADMIN/HOTELDESK only (SERVICE is read-only, same
  split as `discounts`), for the one direct write path a human takes: correcting a
  customer's name/email from the admin Customers page.

Every other write to `customers` — creating a row, incrementing `visit_count`,
bumping `total_spent` — goes through `SECURITY DEFINER` functions
(`upsert_customer_visit`, `add_customer_spend`) that bypass `customers_write`
entirely, the same "RPC does its own thing, RLS isn't the only gate" pattern used
for `orders`/`order_items` above. Two of those functions
(`upsert_customer_visit`, `add_customer_spend`) have **no grant to any role at
all** — they're only reachable from inside `link_order_to_customer`,
`approve_customer_order_request`, `create_room_booking`, `record_payment`, and
`record_room_booking_payment`, never directly via `supabase.rpc()`.
`link_order_to_customer` itself is the one new client-facing grant
(`authenticated`, SERVICE/RESTRODESK/ADMIN — HOTELDESK has no reason to link a
restaurant order to a customer) and does its own `is_active_staff` check before
calling either internal helper. See
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#customer-loyalty--repeat-visits-0033_customerssql-0034_customer_visit_linkingsql)
for the full design and
[API_DOCUMENTATION.md](./API_DOCUMENTATION.md#customer-loyalty-rpcs-0033_customerssql-0034_customer_visit_linkingsql)
for signatures.

## Signup access control (`signup_codes`)

`0035_signup_access_code.sql` adds `signup_codes` — a gate on self-service
restaurant signup (anyone who can create an `auth.users` row can otherwise call
`create_restaurant_and_admin()` and bootstrap a brand-new restaurant + ADMIN for
free). Unlike every other table in this schema, `signup_codes` gets **no
policies at all**:

```sql
alter table public.signup_codes enable row level security;
-- no create policy statements follow
```

RLS is enabled with zero policies, which means — by Postgres's default-deny
behavior — nothing is selectable, insertable, updatable, or deletable by `anon`
or `authenticated` through PostgREST, period. There is deliberately no
`signup_codes_select` or similar policy, because there is no legitimate reason
for any client, staff or not, to read this table directly: a signup code's only
job is to be checked server-side, not displayed. This is the same
internal-only philosophy already used for helper functions like
`upsert_customer_visit`/`add_customer_spend` (`0033_customers.sql`) that have no
client grant — here it's applied to a *table* instead of a function.

The sole reader is the `exists (select 1 from public.signup_codes where code =
p_signup_code and is_active)` check inside the `SECURITY DEFINER`
`create_restaurant_and_admin()` function, which runs with the privileges of its
owner (not the caller), so RLS on `signup_codes` never blocks that internal
lookup. See
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#signup-access-control-0035_signup_access_codesql)
for the table shape and
[API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for the updated
`create_restaurant_and_admin` signature.

## Per-hour table occupancy charge (`table_hourly_rates`)

`0036_table_hourly_charge.sql` adds `table_hourly_rates` — an admin-managed list
of preset hourly rates (e.g. `100.00`, `150.00`) staff pick from when adding a
per-hour table occupancy charge to a dine-in order — and follows the exact
split-policy pattern already used for `discounts`:

- `table_hourly_rates_select` — SERVICE/RESTRODESK/ADMIN, since staff pricing a
  charge at billing time need to read the preset list, not just ADMIN.
- `table_hourly_rates_write` — ADMIN only, `for all` (covers insert and delete;
  there's no update policy because nothing in this schema ever edits a preset's
  `rate` in place — removing and re-adding a different rate is the only
  supported change, and either way it never retroactively affects an order
  that already applied a charge, since the rate actually used is copied onto
  `orders.hourly_rate` at `apply_table_hourly_charge()` time).

The RPC-level work — `apply_table_hourly_charge`/`remove_table_hourly_charge`
(SERVICE/RESTRODESK/ADMIN, each does its own `is_active_staff` check) — isn't
gated by `table_hourly_rates` RLS at all: those RPCs accept any positive
`p_hourly_rate` the caller passes, they don't require it to match a row in this
table. `table_hourly_rates` is purely a UI convenience list, not a server-side
whitelist. See
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#per-hour-table-occupancy-charge-0036_table_hourly_chargesql)
and [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for the RPC signatures and
guard conditions.

## Payment gateway (`room_booking_payment_intents` / `order_payment_intents`)

`0039_payment_gateway_integration.sql` adds online (eSewa/Khalti) payment for
a hotel booking or a restaurant QR order's invoice, and with it, this schema's
**first trust boundary that isn't `is_active_staff`**:

- `room_booking_payment_intents_select` / `order_payment_intents_select` —
  the only policies on either table, `for select to authenticated` (HOTELDESK/
  OWNER/ADMIN and RESTRODESK/OWNER/ADMIN respectively), so staff can review a
  stuck/failed checkout. **No insert/update/delete policy exists for anyone,
  including ADMIN** — every write to either table happens inside
  `create_gateway_payment_intent()` / `verify_and_record_gateway_payment()`,
  which run `SECURITY DEFINER` and bypass these SELECT-only policies the same
  way every other RPC in this file bypasses the table policy it sits in front
  of.
- Those two RPCs are themselves `revoke`d from `public`, `anon`, and
  `authenticated`, and `grant`ed **only to `service_role`**. This is new:
  every other `SECURITY DEFINER` RPC in this schema re-derives the caller's
  role from `profiles`/`auth.uid()` via `is_active_staff` and trusts nothing
  about who's calling; these two instead trust *no one* except whoever holds
  the project's service-role secret — there is no signed-in user, staff or
  anonymous, for whom `auth.uid()` or `is_active_staff` would even mean
  anything inside them, since they're designed to be called only from a
  trusted Edge Function talking to the gateway server-to-server, never from
  the browser client. The `revoke`/`grant` pair *is* the authorization check
  here, not a substitute for a missing one.
- The two tables' rows are still fully tenant-scoped (`restaurant_id`, FK'd to
  `restaurants`/`room_bookings`/`orders`) and the two RPCs still re-derive
  every financial amount fresh from `room_booking_payments`/`payments` rather
  than trusting anything passed in — the service-role grant removes the "is
  this caller even allowed to invoke this function" check, not the "is this
  amount/ownership actually correct" one.
- The one `anon`-reachable addition, `get_order_bill_for_payment(p_order_id,
  p_payment_token)`, follows the exact same pattern as every other anon RPC in
  this file: no table policy grants it anything, it does its own token check
  (`orders.customer_payment_token`) and is rate-limited via
  `enforce_rate_limit()`. See
  [the QR self-ordering anonymous access section](#anonymous-access-qr-self-ordering)
  above for where that token comes from.

See [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#payment-gateway-integration-0039_payment_gateway_integrationsql)
and [API_DOCUMENTATION.md](./API_DOCUMENTATION.md#payment-gateway-rpcs-0039_payment_gateway_integrationsql)
for the table shapes and RPC signatures.

## Cross-restaurant isolation

Every policy's `USING`/`WITH CHECK` clause goes through `is_active_staff`, which joins
against the caller's *own* `profiles.restaurant_id` — there is no code path where a
restaurant ID is taken from client input and trusted directly. Combined with the
`restaurants` table having no cross-tenant foreign keys (see
[DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md)), a user authenticated for
Restaurant A can never read or write a row belonging to Restaurant B, regardless of
which ID they put in a request.
