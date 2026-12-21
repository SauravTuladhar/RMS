# E2E tests

Live, real-backend end-to-end tests for the RMS app. There's no local Supabase
stack available in this environment (no Docker), so this suite runs directly
against the real "Momo Palace" production project instead of a disposable
copy. Every spec here is written to be safe to re-run:

- Each spec looks up a safe target at runtime instead of hardcoding one -- e.g.
  `full-flow.spec.ts` only ever picks up a table that is currently `AVAILABLE`
  with zero guests, and `hotel-booking.spec.ts` only ever books a room + date
  range it has just confirmed (via `check_room_availability`) is genuinely free.
- Any spec that creates a staff/user account uses a throwaway, obviously-test
  email/identity (e.g. `e2e-frontdesk-<timestamp>@example.test`,
  `e2e-booking-<timestamp>@example.test`) and cleans it up (deactivates or
  cancels it) at the end.
- Any order/booking a spec creates is force-closed to a terminal state, or
  deleted outright where RLS allows it, so it never pollutes reports --
  `WRITTEN_OFF` (not `COMPLETED`) for orders; `hotel-booking.spec.ts`'s test
  booking (and its `customers` row) is DELETEd outright rather than left
  behind `CANCELLED`, since its RLS policy is `for all` (covers delete, not
  just update). `billing-invoice.spec.ts` follows the same "delete outright"
  rule for the `invoices`/`invoice_items`/`payments` rows it creates (all
  three carry a `for all` RLS policy too), and deliberately never lets its
  test order reach `COMPLETED` in the first place -- see that spec's own
  section below for why (`orders_prevent_terminal_status_change` makes
  `COMPLETED` a one-way door, so the only safe option is to never cross it).
- Cleanup runs in a `finally` block in every spec, so it still runs if an
  assertion fails partway through.

If the suite is interrupted (e.g. the process is killed) before cleanup runs,
check for and manually fix:
- A `profiles` row with `email` like `e2e-frontdesk-*@example.test` -- set
  `is_active = false` or delete it.
- The test table stuck as `OCCUPIED` with a `WRITTEN_OFF` order -- clear it
  from the UI.
- (`hotel-booking.spec.ts` only) A `room_bookings` row with `guest_email`
  like `e2e-booking-*@example.test` / `guest_phone` like `+e2e-*` -- delete
  it directly (or cancel it from the UI), and delete the matching
  `customers` row keyed on that same phone. A couple of `NEW_BOOKING`
  `notifications` rows for it are expected to remain -- see that spec's own
  section below for why those specifically can't be cleaned up.
- (`module-toggle.spec.ts` only) `restaurant_settings.hotel_module_enabled`
  left `false` for the tenant -- flip it back on in Settings.
- (`billing-invoice.spec.ts` only) An order with `customer_name` like
  `E2E Billing Test *` left in a non-terminal status (it must never be left
  `COMPLETED` -- write it off instead), or its table stuck as
  `OCCUPIED`/`BILL_REQUESTED` -- write off the order and clear the table from
  the UI. Also check for a stray `invoices` row for that order (and its
  `invoice_items`/`payments` rows) -- delete the `payments` row(s) first
  (`invoices` has `on delete restrict` from `payments`), then the
  `invoice_items`/`invoices` rows, either from the UI's invoice view or
  directly.

## What it covers

### `full-flow.spec.ts`

Three bugs fixed in this session, end to end against the real app and database:

1. A table's QR code used to encode `.../order/<id>/undefined` when
   `qr_token` was missing or null. The test opens the QR dialog and asserts
   the encoded URL never contains `undefined` and matches a real token.
2. FRONTDESK staff couldn't create orders or clear tables, because
   production was silently missing most of the FRONTDESK-role migration's
   effect. The test creates a FRONTDESK login, has it review and approve a
   customer order request, and clear the table afterward.
3. Staff creation was broken (stale Edge Function / masked error messages).
   The test creates a brand-new FRONTDESK login through the real "Add staff"
   UI flow and confirms the profile exists with the right role.

It also exercises the customer-facing self-ordering flow end to end: an
anonymous browser context scans the (now-valid) QR link, browses the menu,
and submits an order -- then FRONTDESK reviews and approves it.

### `billing-invoice.spec.ts`

The ADMIN billing/invoicing flow, end to end against the real
`generate_invoice`/`record_payment` RPCs (latest bodies: migrations `0036`
and `0034` respectively):

1. Finds a runtime-discovered `AVAILABLE` table with zero guests and the
   restaurant's cheapest currently-available (non-archived) menu item, then
   seeds one throwaway order for one unit of it via
   `create_order_with_items` and drives its single item straight to
   `SERVED` via `update_order_item_status` (ADMIN/OWNER may make any
   item-status transition), which puts the order itself into `SERVED`.
2. As ADMIN/OWNER in the UI: opens `/admin/billing`, confirms the order
   shows up under "To invoice", clicks "Generate invoice", and confirms (a)
   the order immediately drops out of that list (it's filtered the moment an
   invoice exists for it, regardless of payment status), and (b) the
   invoice's snapshotted `subtotal`/`tax_amount`/`service_charge_amount`/
   `discount_amount` exactly match the order's own billing fields, and its
   `total_amount` is their sum (item total + tax, net of discount, plus
   service charge).
3. Opens the new invoice from the "Invoices" tab and records a **partial**
   payment (half the invoice total) via the amount field + "Record payment"
   -- deliberately not the "Full" shortcut. Confirms the invoice shows
   `PARTIALLY PAID` (not `PAID`), the payment appears in the invoice's
   payment history with the right amount and method, the underlying order
   is still `SERVED` (not `COMPLETED`), and "To invoice" still has nothing
   for that order afterward.

It deliberately does **not** create a throwaway staff login -- ADMIN/OWNER
(the account already required by every spec here) can already generate
invoices and record payments, so there's no extra account to clean up.

It deliberately pays only **half** the invoice, never the full amount. This
is not a shortcut: `record_payment` (migration `0034`) marks the order
`COMPLETED` the instant an invoice is fully paid, and
`orders_prevent_terminal_status_change` (migration `0008`) then blocks *any*
further update to that order's `order_status`, for every role, with no RPC
or policy able to undo it -- `force_close_order` itself explicitly refuses a
`COMPLETED` order. A real completed payment would therefore leave one
genuine `COMPLETED` order in production revenue reports permanently, not
just for the run. Paying half keeps `record_payment`'s auto-complete branch
from ever firing, so the order stays `SERVED` and cleanup can always
force-close it to `WRITTEN_OFF` -- while still exercising the real
payment-recording RPC, UI, and payment-history/invoice-`payment_status`
paths end to end. To keep the footprint as small as possible it always uses
quantity 1 of the cheapest available menu item. Cleanup deletes the
`payments` row it created, then the `invoice_items`/`invoices` rows (all
three tables carry their own `for all` RLS policy scoped to
`is_active_staff(['RESTRODESK','OWNER','ADMIN'])` -- see
`supabase/migrations/0023_rename_waiter_and_frontdesk_roles.sql` -- so the
signed-in ADMIN session can delete them directly, `payments` first since
`payments.invoice_id -> invoices` is `on delete restrict`), force-closes any
order still non-terminal on the table to `WRITTEN_OFF`, and clears the table
back to `AVAILABLE` -- all in a `finally` block regardless of how far the
test got. If an order somehow did end up `COMPLETED` (which it is designed
to never do), cleanup logs that loudly rather than attempting -- or
silently failing at -- the impossible revert.

### `module-toggle.spec.ts`

The per-restaurant hotel/restaurant module toggle (migration `0037`/`0038`):
as ADMIN, turns `hotel_module_enabled` off, confirms the Hotel nav items and
`/admin/hotel/rooms` both disappear behind `ModuleDisabledNotice`, then turns
it back on and confirms everything is restored. Reads the setting's starting
value first and restores it in `finally`, and skips itself unless the tenant
starts with the module on.

### `hotel-booking.spec.ts`

The public, unauthenticated hotel booking flow (`/book`,
`PublicBookingPage.tsx`), end to end against the real anon RPCs
(`get_public_hotel_info`, `check_room_availability`, `create_room_booking`,
`get_room_booking_status`, as currently defined by
`supabase/migrations/0038_module_toggle_enforcement.sql`):

1. Looks up the tenant's currently-active rooms and, for each, probes
   `check_room_availability` ~200+ days out (and a couple of weeks beyond
   that if needed) to find a room + date range that's genuinely free right
   now, rather than assuming one.
2. As an anonymous browser context with no login, opens `/book`, picks that
   room and date range, and confirms the "Available for these dates"
   indicator. Fills in an obviously-synthetic guest name/phone/email, then
   (cheaply, with no RPC round-trip) confirms entering more guests than the
   room's `max_guests` shows the inline error and disables "Confirm
   booking" -- before resetting to a valid guest count and submitting for
   real.
3. Confirms the confirmation panel shows a real booking reference and the
   exact nights/subtotal/tax/total math (`subtotal = nights * nightly_rate`,
   `tax = round(subtotal * tax_percent / 100, 2)`, `total = subtotal + tax`,
   mirroring `create_room_booking`'s own calculation).
4. Uses the same page's "look up your booking" card with that reference +
   phone to confirm the public status lookup RPC (`get_room_booking_status`)
   reports it back correctly (room, `PENDING`, `UNPAID`).
5. Cross-checks directly against `room_bookings` that the row landed with
   the right room, dates, guest details, and amounts.
6. Opens a second, independent anonymous browser context and tries to book
   the *exact same* room and dates -- confirms it's shown as "Not available
   for these dates" and "Confirm booking" stays disabled, proving the
   overlap check actually blocks a conflicting booking (no booking is
   created in this step; it's expected to fail client-side).
7. Deletes the test booking outright from `room_bookings` in a `finally`
   block -- `room_bookings_all`'s RLS policy is `for all to authenticated`
   gated only on staff role, i.e. it permits delete, not just update/cancel,
   so there's no need to leave a `CANCELLED` row behind the way orders leave
   a `WRITTEN_OFF` one. Also deletes the `customers` row `create_room_booking`
   creates for the synthetic guest phone (via `upsert_customer_visit`). Does
   **not** delete the `NEW_BOOKING` `notifications` rows the RPC inserts for
   HOTELDESK/OWNER/ADMIN -- migration `0008`'s RLS grants no delete policy on
   `notifications` at all (by design: notifications are only ever written by
   `SECURITY DEFINER` RPCs, never by a direct client insert/delete), and its
   one update policy only covers rows addressed to `recipient_id = auth.uid()`,
   which these role-broadcast rows aren't. A couple of harmless, non-financial
   notification rows for the synthetic booking are left behind as a result;
   this is a known, intentional gap, not an oversight.

## Running it

1. Start the dev server in one terminal: `npm run dev` (defaults to
   `http://localhost:5173`).
2. Set credentials for an OWNER or ADMIN account on the restaurant you want
   to test against. Either export them or put them in `.env.e2e` at the repo
   root (gitignored):

   ```
   E2E_OWNER_EMAIL=owner@example.com
   E2E_OWNER_PASSWORD=...
   ```

   `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are read from the repo's
   existing `.env`, so you don't need to duplicate those.

3. Run: `npm run test:e2e` (runs every spec in this folder), or target one
   file with `npx playwright test tests/e2e/hotel-booking.spec.ts`.

If no OWNER/ADMIN credentials are configured, every spec skips itself. Beyond
that, each spec has its own runtime safety check it skips on rather than
guessing: `full-flow.spec.ts` skips if no `AVAILABLE` table with zero guests
exists right now; `billing-invoice.spec.ts` skips if no `AVAILABLE` table with
zero guests exists, there's no available (non-archived) menu item to order, or
the cheapest item's total is too small to split into a partial payment;
`module-toggle.spec.ts` skips unless the tenant's `hotel_module_enabled`
already starts `true`; `hotel-booking.spec.ts` skips if the hotel module is
off, there are no active rooms, or it can't find a free room + date
combination. All skips print a clear reason rather than failing or touching
state they shouldn't.
