# API Documentation

This project has no REST/GraphQL API of its own. The "API" is Supabase's
auto-generated PostgREST layer (plain table reads/writes, governed by RLS — see
[RLS_POLICIES.md](./RLS_POLICIES.md)) plus a set of atomic RPC functions for
multi-step workflows, defined across
`supabase/migrations/0009_rpc_functions.sql`, `0010_table_lifecycle_and_enhancements.sql`,
`0012_reserved_table_ordering.sql`, `0013_customer_qr_ordering.sql`, `0015` (extends
FRONTDESK billing/inventory access), `0016` (rate limiting), `0017` (client error
logging), `0022_hotel_rooms_and_bookings.sql` (the hotel/room-booking RPCs below),
`0028` (discount authorization), `0030` (scheduled hold-expiry sweep — not a client
RPC, see [Scheduled jobs](#scheduled-jobs) below), `0032` (public menu RPC),
`0033_customers.sql`/`0034_customer_visit_linking.sql` (the customer-loyalty RPCs
below), `0036_table_hourly_charge.sql` (the per-hour table occupancy charge
RPCs below; also redefines `recompute_order_totals`/`generate_invoice` body-only),
and `0039_payment_gateway_integration.sql` (the payment-gateway RPCs below;
also redefines `get_customer_order_request_status` body-only)
(`0011`/`0014` reconcile the `FRONTDESK` role into several of these but
introduce no new RPC — see
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#what-changed-after-0013); `0023` renamed
`WAITER`/`FRONTDESK` to `SERVICE`/`RESTRODESK` in every role check below, and `0025`
merged `OWNER` into `ADMIN` — role lists below show the live, effective roles only;
a couple of pre-`0025` RPC bodies still carry the now-dead `'OWNER'` literal
alongside `'ADMIN'` in their role-check array, which is harmless since no profile is
ever `OWNER` again):

**Authenticated staff RPCs** (callable only by a signed-in profile; each does its own
role check inside, not just RLS):

- `create_restaurant_and_admin(p_restaurant_name, p_full_name, p_signup_code,
  p_phone default null)` — bootstraps a new restaurant + its ADMIN (replaces the
  pre-`0025` `create_restaurant_and_owner`, which bootstrapped an `OWNER`). Since
  `0035`, also requires `p_signup_code` (no default): the call fails with
  `Invalid registration code` unless it matches an `is_active` row in the
  internal-only `signup_codes` table (currently seeded with one code, `'Create
  Business'` — see [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#signup-access-control-0035_signup_access_codesql)
  and [RLS_POLICIES.md](./RLS_POLICIES.md)). Note `p_signup_code` is declared
  *before* `p_phone` in the signature, not appended after it — Postgres requires
  non-default parameters to precede defaulted ones. Both current call sites use
  named parameters via `supabase.rpc('create_restaurant_and_admin', { p_restaurant_name,
  p_full_name, p_phone, p_signup_code })`, so argument order in the JS call is
  unaffected: `src/features/auth/SignupPage.tsx` (public signup form) and
  `src/features/auth/CompleteSetupPage.tsx` (manual-setup fallback after OAuth/
  magic-link signup).
- `create_order_with_items` — SERVICE/RESTRODESK/ADMIN. Seats a `DINE_IN` order on
  an `AVAILABLE` **or `RESERVED`** table (the latter since `0012`).
- `add_order_batch` — SERVICE/RESTRODESK/ADMIN. Adds a new kitchen ticket to an
  existing order without resending earlier items.
- `update_order_item_status` — CHEF/SERVICE/RESTRODESK/ADMIN, each restricted to
  the status transitions their role is allowed (e.g. SERVICE/RESTRODESK may only mark
  `READY → SERVED`).
- `request_bill` — SERVICE/RESTRODESK/ADMIN.
- `apply_order_discount` — **RESTRODESK/ADMIN** may *apply* an existing discount
  (SERVICE lost this entirely in `0028`); a discount flagged
  `requires_authorization` additionally requires **ADMIN** specifically. Only
  RESTRODESK/ADMIN can define one at all (that's a plain table write via
  `services/billing.ts`, not an RPC — SERVICE can never author a discount code).
  Clearing a discount (`p_discount_id = null`) is exempt from the authorization
  check.
- `close_table` — SERVICE/RESTRODESK/ADMIN. Resets a table with no unsettled
  orders back to `AVAILABLE`.
- `apply_table_hourly_charge(p_order_id, p_hourly_rate)` — SERVICE/RESTRODESK/ADMIN,
  added `0036`. Prices a per-hour table occupancy charge off the order's table's
  `occupied_at` timestamp (exact fractional hours since the table became
  `OCCUPIED`) × `p_hourly_rate`, and stores the result on `orders.hourly_rate`/
  `hourly_occupied_hours`/`hourly_charge_amount`. Raises if: the order doesn't
  exist; the caller isn't authorized; `restaurant_settings.hourly_table_charge_enabled`
  is `false`; the order has no `table_id` (non-dine-in); the table's `occupied_at`
  is `null` (not currently tracked as occupied); an invoice already exists for the
  order; the order is `COMPLETED`/`CANCELLED` (note: **not** blocked at
  `BILL_REQUESTED`, unlike `apply_order_discount` — this is normally applied right
  when the bill is requested); or `p_hourly_rate <= 0`. Calls
  `recompute_order_totals` afterward, which folds `hourly_charge_amount` into the
  order's taxable base (alongside the item subtotal) before computing service
  charge/tax/total — see [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#per-hour-table-occupancy-charge-0036_table_hourly_chargesql).
- `remove_table_hourly_charge(p_order_id)` — SERVICE/RESTRODESK/ADMIN, added
  `0036`. Clears a previously applied hourly charge (sets `hourly_rate`/
  `hourly_occupied_hours`/`hourly_charge_amount` back to `null`) and recomputes
  totals. Same authorization/invoice-exists/terminal-status guards as
  `apply_table_hourly_charge`, but doesn't require the feature to still be
  enabled or the table to still be occupied — clearing a charge must always be
  possible.
- `hold_order_and_release_table` / `resume_held_order` — SERVICE/RESTRODESK/ADMIN.
  Customer steps out before paying; the table is freed immediately and the order
  resumes (optionally on a different table) later.
- `merge_tables` — SERVICE/RESTRODESK/ADMIN. Combines a secondary table's order
  into a primary one and frees the secondary table.
- `transfer_order_table` — SERVICE/RESTRODESK/ADMIN. Moves an order to a
  different `AVAILABLE` table.
- `force_close_order` — **ADMIN only.** Manager write-off of an order with an
  outstanding balance; never granted to SERVICE/RESTRODESK.
- `generate_invoice` / `record_payment` / `process_refund` / `record_purchase` —
  **ADMIN/RESTRODESK** as of `0015` (RESTRODESK handles cashier/billing duties
  day to day); still no SERVICE/CHEF access. Since `0034`, `record_payment` also
  credits the paid order's linked customer's `total_spent` if one is set. Since
  `0036`, `generate_invoice` also copies the order's `hourly_rate`/
  `hourly_occupied_hours`/`hourly_charge_amount` into matching `..._snapshot`
  columns on the invoice (same body-only change pattern as the `0034` customer
  one — no signature change, every other column/behavior identical).
- `regenerate_table_qr_token` — **ADMIN only.** Rotates a table's QR
  "credential"; the old printed code stops working immediately.
- `approve_customer_order_request` / `reject_customer_order_request` —
  SERVICE/RESTRODESK/ADMIN. Approval doesn't reimplement order creation — it
  calls `create_order_with_items`/`add_order_batch` directly with the request's
  stored items; since `0034` it also links the resulting order to a `customers`
  row if the request carried a phone number.
- `link_order_to_customer(p_order_id, p_customer_phone, p_customer_name?)` —
  SERVICE/RESTRODESK/ADMIN, added in `0033`. Looks up or creates a `customers` row
  by phone and links it to an **already-created** order — used by the dine-in
  order dialog as a non-blocking follow-up step after `create_order_with_items`
  succeeds, so that function's own signature never had to change. See
  [Customer loyalty RPCs](#customer-loyalty-rpcs-0033_customerssql-0034_customer_visit_linkingsql)
  below for the full picture, including the two internal (no client grant)
  helpers it shares with several other functions.
**Hotel staff RPCs** — HOTELDESK/ADMIN only, added in `0022_hotel_rooms_and_bookings.sql`
(each does its own `is_active_staff` check, same pattern as the restaurant RPCs above):

- `confirm_room_booking(p_booking_id)` — `PENDING` → `CONFIRMED`, recording the
  confirming staffer.
- `cancel_room_booking(p_booking_id, p_reason?)` — `PENDING`/`CONFIRMED` → `CANCELLED`.
- `check_in_room_booking(p_booking_id)` — `CONFIRMED` → `CHECKED_IN`.
- `check_out_room_booking(p_booking_id)` — `CHECKED_IN` → `CHECKED_OUT`.
- `record_room_booking_payment(p_booking_id, p_amount, p_method, p_reference_number?, p_notes?, p_idempotency_key?)`
  — mirrors `record_payment`: idempotent via `(booking_id, idempotency_key)`, caps at
  the booking's `total_amount`, flips `payment_status` to `PARTIALLY_PAID`/`PAID`,
  and (since `0034`) credits the booking's linked customer's `total_spent` if one is
  set.

**Anonymous (`anon`) RPCs** — the only functions in the whole schema callable without a
login, each validating a token itself rather than relying on RLS (see
[RLS_POLICIES.md](./RLS_POLICIES.md#anonymous-access-qr-self-ordering)). As of `0016`,
the first three are also rate-limited per table/request via `enforce_rate_limit()`
(keyed by `table_id`/`request_id`, since PostgREST gives these no reliable client IP):

- `resolve_table_by_qr(table_id, qr_token)` — validates the table's QR "credential,"
  returns display info for the public ordering page.
- `submit_customer_order_request(table_id, qr_token, customer_name, customer_count, items, customer_phone?)`
  — stores a `PENDING` self-order request and notifies staff. Returns a
  `request_token` the customer's browser needs to check its own status.
  `customer_phone` (added `0034`) is stored on the request but doesn't create a
  `customers` row yet — a request can still be rejected, so the visit is only
  recorded once `approve_customer_order_request` resolves it to a real order. This
  is the one RPC in the whole schema whose parameter list was ever changed after
  the fact (via drop + recreate, not `create or replace` — see
  [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#customer-loyalty--repeat-visits-0033_customerssql-0034_customer_visit_linkingsql)
  for why that distinction matters here).
- `get_customer_order_request_status(request_id, request_token)` — what the
  customer's live status page polls; requires the token, not just the id. Since
  `0039`, also mints and returns `orders.customer_payment_token` (as
  `payment_token` in the response jsonb) the first time this is polled after
  the linked order reaches `BILL_REQUESTED`/`COMPLETED` — see
  [Payment gateway RPCs](#payment-gateway-rpcs-0039_payment_gateway_integrationsql)
  below. `null` if the order hasn't reached that state yet, or if the request
  has no linked order at all (a `REJECTED`/still-`PENDING` request), same as
  every other field here when there's nothing to report.
- `get_order_bill_for_payment(p_order_id, p_payment_token)` — added `0039`,
  rate-limited 60/60s keyed by `p_order_id`. Backs the customer's
  online-payment page with the current invoice balance; see
  [Payment gateway RPCs](#payment-gateway-rpcs-0039_payment_gateway_integrationsql)
  below.
- `log_client_error(context, message, stack?, url?, user_agent?, extra?)` — added in
  `0017`. Lets the anonymous customer page (and every authenticated page, via the
  frontend's `ErrorBoundary`/catch blocks) record a failure to `client_error_logs`,
  reviewable by ADMIN. Never throws back to the caller.
- `get_public_menu(p_restaurant_id)` — added in `0032`, granted to **both** `anon`
  and `authenticated` (the only RPC below granted to both). Backs the public `/menu`
  page: returns active categories/items for one restaurant, the same "active for
  display" filter (`is_active`/`is_available`/not-archived) the QR-ordering anon
  SELECT policies already use, just exposed as a rate-limited RPC instead of a
  table policy since `menu_categories`/`menu_items` have no general-purpose anon
  SELECT grant.

**Hotel booking-site `anon` RPCs** — added in `0022`, for the public booking pages at
`/`, `/rooms`, `/book`, `/restaurant` (`src/features/public/`); each is rate-limited
via `enforce_rate_limit()`, same design as the QR-ordering RPCs above:

- `get_public_hotel_info()` — returns the active restaurant's public info plus its
  active rooms (120 calls/60s, global). Since `0038`, the returned jsonb also
  includes `hotel_module_enabled`/`restaurant_module_enabled` (booleans, read from
  that restaurant's `restaurant_settings` row — this function is `SECURITY
  DEFINER` so it can read that staff-only table regardless of RLS, but still only
  ever surfaces these two flags from it, nothing else), letting the public
  booking/restaurant pages hide themselves when the corresponding module is off.
- `check_room_availability(p_room_id, p_check_in, p_check_out)` — true if no
  non-cancelled booking overlaps the requested date range (60/60s, keyed by room).
- `create_room_booking(p_room_id, p_check_in, p_check_out, p_guest_name, p_guest_email, p_guest_phone, p_num_guests, p_special_requests?)`
  — validates dates/capacity/availability, prices the stay off the room's
  `nightly_rate` and the restaurant's `tax_percent`, inserts a `PENDING` booking, and
  notifies HOTELDESK/ADMIN (10/300s, keyed by room). Returns the booking id,
  reference code, and price breakdown. Since `0034`, also links (or creates) a
  `customers` row by `p_guest_phone` and stamps the booking's `customer_id` — no new
  parameter needed, since `p_guest_phone`/`p_guest_name` already existed. Since
  `0038`, raises `'The hotel module is not enabled for this restaurant'` and makes
  no further changes if that room's `restaurant_settings.hotel_module_enabled` is
  `false` — checked right after the room lookup, before any date/guest-field
  validation, mirroring the `hourly_table_charge_enabled` check in
  `apply_table_hourly_charge` (`0036`). This is the actual enforcement boundary for
  the module toggle on the public booking flow; hiding the booking UI on the
  frontend when the flag is off is UX only.
- `get_room_booking_status(p_booking_reference, p_guest_phone)` — requires **both**
  the reference and the phone number used at booking time, not the reference alone
  (20/60s, keyed by reference).

## Payment gateway RPCs (`0039_payment_gateway_integration.sql`)

Online payment (eSewa/Khalti) for a hotel booking or a restaurant QR
self-order's invoice. `BANK_TRANSFER`/`CASH`/`CARD`/`OTHER` need no new RPC —
those still only ever go through `record_payment`/`record_room_booking_payment`
as before. **Two of the three new RPCs here are `service_role`-only** — the
first new trust boundary in this schema that isn't `is_active_staff`: they are
called from the `gateway-payment-initiate`/`gateway-payment-verify` Edge
Functions (see below), which hold the service-role key and talk to the
gateway server-to-server — never `supabase.rpc()`'d from the browser. The
third is a normal rate-limited `anon` RPC, listed above under the anonymous
RPCs.

- **`create_gateway_payment_intent(p_domain, p_ownership_key, p_gateway, p_booking_id?, p_order_id?, p_amount?)`**
  — **`service_role` only** (`revoke`d from `public`/`anon`/`authenticated`,
  `grant`ed only to `service_role`). `p_domain` is `'hotel_booking'` or
  `'restaurant_order'`; `p_gateway` must be `'ESEWA'` or `'KHALTI'`.
  `p_ownership_key` is the booking's `guest_phone` (hotel) or the order's
  `customer_payment_token` (restaurant) — whatever the guest's own
  browser/session already proved it holds before the Edge Function was ever
  called. `p_amount` is accepted but never trusted: the real amount is always
  the booking's/invoice's current balance, recomputed fresh from
  `room_booking_payments`/`payments`. Inserts an `INITIATED` row into
  `room_booking_payment_intents`/`order_payment_intents` with a fresh,
  server-generated `merchant_txn_id`, writes a `GATEWAY_PAYMENT_INITIATED`
  audit log entry, and returns `{intent_id, merchant_txn_id, gateway, amount,
  restaurant_id}` for the Edge Function to build the gateway redirect URL
  with. Note the declared parameter order isn't domain/booking/order/
  ownership/gateway/amount — Postgres requires every parameter after one with
  a default to also have a default, so the three required parameters come
  first and the three optional ones last (same constraint documented for
  `create_restaurant_and_admin` in `0035`); invisible to the caller either
  way, since the Edge Function dispatches by named parameters.
- **`verify_and_record_gateway_payment(p_domain, p_intent_id, p_gateway_status, p_gateway_transaction_id?, p_failure_reason?)`**
  — **`service_role` only**, same revoke/grant shape. Called only after the
  Edge Function has independently verified the gateway's callback/receipt
  server-to-server — `p_gateway_status` (`'SUCCESS'`/`'FAILED'`) is what that
  verification concluded, not a raw passthrough of anything the browser sent.
  Idempotent: looks the intent up by `p_intent_id` (`for update`) and, if
  already `VERIFIED`, returns the prior result immediately instead of
  reprocessing — mirrors `record_payment`'s own idempotency-key
  look-up-and-short-circuit, just keyed by the intent id, which is then
  passed straight through as `create_idempotency_key` on the real payment
  insert. On `'FAILED'`, flips the intent to `FAILED` with `failure_reason`
  and writes a `GATEWAY_PAYMENT_FAILED` audit log entry, returning
  `{success: false}`. On `'SUCCESS'`: for `hotel_booking`, re-derives the
  booking and re-sums `room_booking_payments` fresh (never trusts the
  intent's stored amount alone), inserts a `room_booking_payments` row
  (`gateway_transaction_id`/`reference_number` = `p_gateway_transaction_id`,
  `received_by = null`, `create_idempotency_key = p_intent_id`), flips
  `payment_status` exactly as `record_room_booking_payment` does, credits
  `add_customer_spend`, and marks the intent `VERIFIED`
  (`created_booking_payment_id` set); for `restaurant_order`, duplicates
  `record_payment`'s entire current (`0034`) body after its own payment
  insert — invoice/order status flip, `deduct_inventory_for_order` once fully
  paid, the `PAYMENT_RECORDED` notification, `add_customer_spend` — against a
  `payments` row inserted the same way. Writes a `GATEWAY_PAYMENT_VERIFIED`
  audit log entry and returns `{success: true, payment_id}`.
- **`get_order_bill_for_payment(p_order_id, p_payment_token)`** — `anon`,
  rate-limited 60 calls/60s keyed by `p_order_id`. Requires
  `orders.customer_payment_token` (minted by `get_customer_order_request_status`,
  see above). Returns `{status: 'AWAITING_INVOICE'}` if no invoice exists yet,
  else `{status, invoice_id, invoice_number, total_amount, amount_paid,
  balance_due, order_status}` (`status` is the invoice's `payment_status`,
  `amount_paid` a fresh sum of `payments.amount` for that invoice).

See [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#payment-gateway-integration-0039_payment_gateway_integrationsql)
for the two new `..._payment_intents` tables and the new
`gateway_payment_intent_status` enum, and
[RLS_POLICIES.md](./RLS_POLICIES.md#payment-gateway-room_booking_payment_intents--order_payment_intents)
for who can read them.

## Scheduled jobs

Not callable by any client — included here because `0030` is the first thing in
this schema that runs on a timer rather than in response to a request.

- `notify_expired_holds()` — added in `0030`, scheduled via
  `cron.schedule('notify-expired-holds', '*/5 * * * *', ...)` (the `pg_cron`
  extension, enabled in the same migration). Every 5 minutes, sweeps every
  restaurant for orders whose `held_until` has passed and that haven't been
  notified on yet (`held_expiry_notified`), broadcasts one `HOLD_EXPIRED`
  notification per such order to ADMIN/RESTRODESK, then flips
  `held_expiry_notified` so the next run doesn't re-notify the same expiry. No
  client ever calls this directly.

## Customer loyalty RPCs (`0033_customers.sql`, `0034_customer_visit_linking.sql`)

See [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#customer-loyalty--repeat-visits-0033_customerssql-0034_customer_visit_linkingsql)
for the full design. Summary of what's callable vs. internal:

- `link_order_to_customer` (authenticated, SERVICE/RESTRODESK/ADMIN) — the only new
  RPC a component calls directly, via `services/customers.ts`'s `linkOrderCustomer`.
- `submit_customer_order_request`'s new `p_customer_phone` param, and
  `create_room_booking`'s reuse of its existing phone/name params — both already
  covered above.
- `upsert_customer_visit` and `add_customer_spend` are **not** client-callable —
  no grant exists for either, by design (same "internal/maintenance" pattern as
  `write_audit_log`/`recompute_order_totals`). They're called only from inside
  `link_order_to_customer`, `approve_customer_order_request`, `create_room_booking`,
  `record_payment`, `record_room_booking_payment`, and (since `0039`)
  `verify_and_record_gateway_payment`.

Each RPC is documented inline at its definition in the relevant migration file
(parameters, return shape, and the invariants it enforces, e.g. status transitions or
multi-tenancy checks).

## Frontend access: the `services/` layer

The frontend never calls `supabase.from(...)` or `supabase.rpc(...)` directly from
components. Each domain has a thin wrapper in `src/services/` that calls the
Supabase client and returns typed results:

| Service | Wraps |
|---|---|
| `services/orders.ts` | `create_order_with_items`, `add_order_batch`, `update_order_item_status`, order/order-item reads |
| `services/billing.ts` | `request_bill`, `apply_order_discount`, `generate_invoice`, `record_payment`, `process_refund`, invoice/payment reads |
| `services/tables.ts` | `close_table`, `hold_order_and_release_table`, `resume_held_order`, `merge_tables`, `transfer_order_table`, `force_close_order`, `regenerate_table_qr_token`, table reads/updates |
| `services/menu.ts` | menu items + categories CRUD; also reused as-is by the public customer page, since it's plain `.from()` reads and the `0013` anon SELECT policies cover it |
| `services/inventory.ts` | inventory item CRUD and stock adjustments |
| `services/expenses.ts` | expense CRUD |
| `services/staff.ts` | staff profile reads, invokes the `create-staff` Edge Function (accepts `ADMIN`/`SERVICE`/`RESTRODESK`/`CHEF`/`HOTELDESK`) and the `admin-change-password` Edge Function (`resetStaffPassword`) |
| `services/reports.ts` | aggregate/report reads (sales, inventory, etc.) |
| `services/notifications.ts` | notification reads/marking read |
| `services/settings.ts` | restaurant settings reads/updates |
| `services/audit.ts` | audit log reads |
| `services/errorLogs.ts` | reads from `client_error_logs` for the Admin error-log page |
| `services/customerRequests.ts` | staff side of QR self-ordering — `listPendingCustomerRequests`, `approve_customer_order_request`, `reject_customer_order_request` |
| `services/customerOrdering.ts` | public/anonymous side of QR self-ordering — `resolve_table_by_qr`, `submit_customer_order_request` (including the `0034` `customerPhone` field), `get_customer_order_request_status` (now also returns the `0039` `payment_token`), plus re-exporting `listCategories`/`listMenuItemsWithOptions` from `services/menu.ts` for the public menu browser. **Not yet updated**: no wrapper exists yet for the new `0039` `get_order_bill_for_payment` anon RPC — a future `services/customerOrdering.ts` (or a new `services/gatewayPayment.ts`) addition, once the online-payment page is built. |
| `services/hotel.ts` | staff side of the hotel module — `listRooms`, `upsertRoom`, `archiveRoom`, `listBookings`, `listPaymentsForBooking`, `confirmBooking`, `cancelBooking`, `checkInBooking`, `checkOutBooking`, `recordBookingPayment` (the last five wrap `confirm_room_booking`/`cancel_room_booking`/`check_in_room_booking`/`check_out_room_booking`/`record_room_booking_payment`) |
| `services/publicBooking.ts` | public/anonymous side of the hotel booking site — `getPublicHotelInfo`, `checkRoomAvailability`, `createRoomBooking`, `getRoomBookingStatus`, wrapping the four hotel `anon` RPCs above |
| `services/publicMenu.ts` | public/anonymous side of the `/menu` page, added `0032` — `getPublicMenu`, wrapping `get_public_menu` |
| `services/customers.ts` | customer loyalty, added `0033`/`0034` — `getCustomerByPhone` (plain `.from('customers')` read, relies on RLS), `linkOrderCustomer` (wraps `link_order_to_customer`), `listCustomers`/`getCustomer`/`updateCustomer` for the admin Customers page |

Components call these service functions through TanStack Query hooks (queries and
mutations), so loading/error/caching states are handled consistently across every
dashboard — and, for the two `customer*` services above, the public ordering page too.

`create_gateway_payment_intent`/`verify_and_record_gateway_payment` (`0039`) are
deliberately **not** wrapped by any `services/*.ts` file — they're `service_role`
only, so no browser code (and therefore no `services/` wrapper) can call them at
all. They're called from the two Edge Functions below instead.

## Edge Functions

| Function | Purpose |
|---|---|
| `create-staff` (`supabase/functions/create-staff`) | Creates an `auth.users` + `profiles` row for a new staff member. Caller must be an active `ADMIN`; the new profile's role must be one of `ADMIN`/`SERVICE`/`RESTRODESK`/`CHEF`/`HOTELDESK`. Runs server-side with the service-role key because `auth.admin.createUser()` is not reachable from the browser client. Deploy with `supabase functions deploy create-staff`. |
| `admin-change-password` (`supabase/functions/admin-change-password`) | Resets another staff member's password. Caller must be an active `ADMIN`, and the target profile must belong to the caller's own `restaurant_id` (an ADMIN can't reset staff passwords in a different restaurant). Enforces a minimum password length server-side and never logs the password. Runs server-side with the service-role key because `auth.admin.updateUserById()` is not reachable from the browser client; a user's *own* password change (`ChangePasswordDialog`) doesn't need this function and goes through `supabase.auth.updateUser()` directly. Deploy with `supabase functions deploy admin-change-password`. |
| `gateway-payment-initiate` (`supabase/functions/gateway-payment-initiate`) | Starts an eSewa/Khalti checkout for a hotel booking or a restaurant order's invoice. Called **anonymously** by a guest/customer browser (no `Authorization`/caller-JWT check — the trust boundary is the domain-specific ownership key, `guest_phone` or `orders.customer_payment_token`, which `create_gateway_payment_intent` validates server-side). Builds the service-role client, calls `create_gateway_payment_intent`, then returns a gateway-specific redirect payload (eSewa: signed form-POST fields; Khalti: a server-to-server `pidx`/`payment_url`, or a placeholder redirect while `KHALTI_SECRET_KEY` is unset). Credentials come from `supabase/functions/_shared/paymentGatewayConfig.ts`. Deploy with `supabase functions deploy gateway-payment-initiate`. |
| `gateway-payment-verify` (`supabase/functions/gateway-payment-verify`) | Verifies an eSewa/Khalti checkout after the gateway redirects the guest's browser back to our own callback page, which calls this function with the callback's query params. Also anonymous, same ownership-key trust boundary (re-enforced inside `verify_and_record_gateway_payment`, not by this function). Performs the gateway's real server-to-server verification call once real credentials exist (eSewa: transaction-status lookup; Khalti: payment lookup), falling back to trusting the callback payload only while credentials are still placeholders. Calls `verify_and_record_gateway_payment` to record the payment (or mark the intent failed) and returns its result. Deploy with `supabase functions deploy gateway-payment-verify`. |

## Realtime

Live-updating views (kitchen order queue, table status boards, notifications) use
Supabase Realtime's Postgres Changes feature via `src/hooks/useRealtimeTable.ts`
rather than polling. The Tables page's pending-self-order badge and the customer's
status page use plain interval polling instead (see
[SETUP_GUIDE.md](./SETUP_GUIDE.md)).
