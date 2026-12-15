# API Documentation

This project has no REST/GraphQL API of its own. The "API" is Supabase's
auto-generated PostgREST layer (plain table reads/writes, governed by RLS — see
[RLS_POLICIES.md](./RLS_POLICIES.md)) plus a set of atomic RPC functions for
multi-step workflows, defined across
`supabase/migrations/0009_rpc_functions.sql`, `0010_table_lifecycle_and_enhancements.sql`,
`0012_reserved_table_ordering.sql`, `0013_customer_qr_ordering.sql`, `0015` (extends
FRONTDESK billing/inventory access), `0016` (rate limiting), `0017` (client error
logging), and `0022_hotel_rooms_and_bookings.sql` (the hotel/room-booking RPCs below)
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

- `create_restaurant_and_admin` — bootstraps a new restaurant + its ADMIN (replaces
  the pre-`0025` `create_restaurant_and_owner`, which bootstrapped an `OWNER`).
- `create_order_with_items` — SERVICE/RESTRODESK/ADMIN. Seats a `DINE_IN` order on
  an `AVAILABLE` **or `RESERVED`** table (the latter since `0012`).
- `add_order_batch` — SERVICE/RESTRODESK/ADMIN. Adds a new kitchen ticket to an
  existing order without resending earlier items.
- `update_order_item_status` — CHEF/SERVICE/RESTRODESK/ADMIN, each restricted to
  the status transitions their role is allowed (e.g. SERVICE/RESTRODESK may only mark
  `READY → SERVED`).
- `request_bill` — SERVICE/RESTRODESK/ADMIN.
- `apply_order_discount` — SERVICE/RESTRODESK/ADMIN may *apply* an existing
  discount; only RESTRODESK/ADMIN can define one (that's a plain table write via
  `services/billing.ts`, not an RPC — SERVICE can never author a discount code).
- `close_table` — SERVICE/RESTRODESK/ADMIN. Resets a table with no unsettled
  orders back to `AVAILABLE`.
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
  day to day); still no SERVICE/CHEF access.
- `regenerate_table_qr_token` — **ADMIN only.** Rotates a table's QR
  "credential"; the old printed code stops working immediately.
- `approve_customer_order_request` / `reject_customer_order_request` —
  SERVICE/RESTRODESK/ADMIN. Approval doesn't reimplement order creation — it
  calls `create_order_with_items`/`add_order_batch` directly with the request's
  stored items.
**Hotel staff RPCs** — HOTELDESK/ADMIN only, added in `0022_hotel_rooms_and_bookings.sql`
(each does its own `is_active_staff` check, same pattern as the restaurant RPCs above):

- `confirm_room_booking(p_booking_id)` — `PENDING` → `CONFIRMED`, recording the
  confirming staffer.
- `cancel_room_booking(p_booking_id, p_reason?)` — `PENDING`/`CONFIRMED` → `CANCELLED`.
- `check_in_room_booking(p_booking_id)` — `CONFIRMED` → `CHECKED_IN`.
- `check_out_room_booking(p_booking_id)` — `CHECKED_IN` → `CHECKED_OUT`.
- `record_room_booking_payment(p_booking_id, p_amount, p_method, p_reference_number?, p_notes?, p_idempotency_key?)`
  — mirrors `record_payment`: idempotent via `(booking_id, idempotency_key)`, caps at
  the booking's `total_amount`, flips `payment_status` to `PARTIALLY_PAID`/`PAID`.

**Anonymous (`anon`) RPCs** — the only functions in the whole schema callable without a
login, each validating a token itself rather than relying on RLS (see
[RLS_POLICIES.md](./RLS_POLICIES.md#anonymous-access-qr-self-ordering)). As of `0016`,
the first three are also rate-limited per table/request via `enforce_rate_limit()`
(keyed by `table_id`/`request_id`, since PostgREST gives these no reliable client IP):

- `resolve_table_by_qr(table_id, qr_token)` — validates the table's QR "credential,"
  returns display info for the public ordering page.
- `submit_customer_order_request(table_id, qr_token, customer_name, customer_count, items)`
  — stores a `PENDING` self-order request and notifies staff. Returns a
  `request_token` the customer's browser needs to check its own status.
- `get_customer_order_request_status(request_id, request_token)` — what the
  customer's live status page polls; requires the token, not just the id.
- `log_client_error(context, message, stack?, url?, user_agent?, extra?)` — added in
  `0017`. Lets the anonymous customer page (and every authenticated page, via the
  frontend's `ErrorBoundary`/catch blocks) record a failure to `client_error_logs`,
  reviewable by ADMIN. Never throws back to the caller.

**Hotel booking-site `anon` RPCs** — added in `0022`, for the public booking pages at
`/`, `/rooms`, `/book`, `/restaurant` (`src/features/public/`); each is rate-limited
via `enforce_rate_limit()`, same design as the QR-ordering RPCs above:

- `get_public_hotel_info()` — returns the active restaurant's public info plus its
  active rooms (120 calls/60s, global).
- `check_room_availability(p_room_id, p_check_in, p_check_out)` — true if no
  non-cancelled booking overlaps the requested date range (60/60s, keyed by room).
- `create_room_booking(p_room_id, p_check_in, p_check_out, p_guest_name, p_guest_email, p_guest_phone, p_num_guests, p_special_requests?)`
  — validates dates/capacity/availability, prices the stay off the room's
  `nightly_rate` and the restaurant's `tax_percent`, inserts a `PENDING` booking, and
  notifies HOTELDESK/ADMIN (10/300s, keyed by room). Returns the booking id,
  reference code, and price breakdown.
- `get_room_booking_status(p_booking_reference, p_guest_phone)` — requires **both**
  the reference and the phone number used at booking time, not the reference alone
  (20/60s, keyed by reference).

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
| `services/staff.ts` | staff profile reads, invokes the `create-staff` Edge Function (accepts `ADMIN`/`SERVICE`/`RESTRODESK`/`CHEF`/`HOTELDESK`) |
| `services/reports.ts` | aggregate/report reads (sales, inventory, etc.) |
| `services/notifications.ts` | notification reads/marking read |
| `services/settings.ts` | restaurant settings reads/updates |
| `services/audit.ts` | audit log reads |
| `services/errorLogs.ts` | reads from `client_error_logs` for the Admin error-log page |
| `services/customerRequests.ts` | staff side of QR self-ordering — `listPendingCustomerRequests`, `approve_customer_order_request`, `reject_customer_order_request` |
| `services/customerOrdering.ts` | public/anonymous side of QR self-ordering — `resolve_table_by_qr`, `submit_customer_order_request`, `get_customer_order_request_status`, plus re-exporting `listCategories`/`listMenuItemsWithOptions` from `services/menu.ts` for the public menu browser |
| `services/hotel.ts` | staff side of the hotel module — `listRooms`, `upsertRoom`, `archiveRoom`, `listBookings`, `listPaymentsForBooking`, `confirmBooking`, `cancelBooking`, `checkInBooking`, `checkOutBooking`, `recordBookingPayment` (the last five wrap `confirm_room_booking`/`cancel_room_booking`/`check_in_room_booking`/`check_out_room_booking`/`record_room_booking_payment`) |
| `services/publicBooking.ts` | public/anonymous side of the hotel booking site — `getPublicHotelInfo`, `checkRoomAvailability`, `createRoomBooking`, `getRoomBookingStatus`, wrapping the four hotel `anon` RPCs above |

Components call these service functions through TanStack Query hooks (queries and
mutations), so loading/error/caching states are handled consistently across every
dashboard — and, for the two `customer*` services above, the public ordering page too.

## Edge Functions

| Function | Purpose |
|---|---|
| `create-staff` (`supabase/functions/create-staff`) | Creates an `auth.users` + `profiles` row for a new staff member. Caller must be an active `ADMIN`; the new profile's role must be one of `ADMIN`/`SERVICE`/`RESTRODESK`/`CHEF`/`HOTELDESK`. Runs server-side with the service-role key because `auth.admin.createUser()` is not reachable from the browser client. Deploy with `supabase functions deploy create-staff`. |

## Realtime

Live-updating views (kitchen order queue, table status boards, notifications) use
Supabase Realtime's Postgres Changes feature via `src/hooks/useRealtimeTable.ts`
rather than polling. The Tables page's pending-self-order badge and the customer's
status page use plain interval polling instead (see
[SETUP_GUIDE.md](./SETUP_GUIDE.md)).
