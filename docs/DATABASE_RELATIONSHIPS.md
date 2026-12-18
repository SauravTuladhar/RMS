# Database Relationships

## Tenancy

Every table (directly or via a denormalized column) carries `restaurant_id`, which
traces back to `restaurants.id`. There is no cross-restaurant foreign key anywhere in
the schema — a row can only ever point at other rows within the same restaurant, and
RLS (see [RLS_POLICIES.md](./RLS_POLICIES.md)) enforces that no query can read or write
across that boundary.

```
restaurants
  └─ profiles            (restaurant_id, role)
  └─ restaurant_settings (1:1 — tax %, service charge %, sequence counters)
  └─ restaurant_tables   (qr_token — the public self-order "credential")
  │    └─ customer_order_requests (PENDING until a staff member approves/rejects it)
  └─ menu_categories
  │    └─ menu_items
  │         ├─ menu_item_variants
  │         ├─ menu_item_addons
  │         └─ recipes ──► inventory_ingredients ◄── purchases ◄── suppliers
  └─ discounts
  └─ orders                     ── customer_id → customers (nullable, added 0033)
  └─ notifications       (related_booking_id → room_bookings, added 0022)
  └─ expenses
  └─ audit_logs
  └─ client_error_logs   (restaurant_id nullable — unresolvable for some anon/QR errors)
  └─ rooms                      (hotel module, added 0022)
  │    └─ room_bookings         ── customer_id → customers (nullable, added 0033)
  │         └─ room_booking_payments
  └─ customers                  (loyalty module, added 0033 — see below)
  └─ table_hourly_rates         (hourly table charge presets, added 0036 — see below)
```

`rpc_rate_limits` (added `0016`) isn't shown above since it has no `restaurant_id` at
all — it's a bucket/key counter (e.g. keyed by `table_id` or `request_id` as plain
text) shared across the whole project, not a tenant-scoped business table.

## The order lifecycle

```
restaurant_tables (AVAILABLE or RESERVED — seating an arriving guest at a
                    reserved table uses the same RPC, since 0012)
        │  create_order_with_items()
        ▼
     orders (OPEN) ──1:1──► order_batches #1 ──1:N──► order_items (NEW × n)
        │         │                                         │
        │         │  link_order_to_customer()                │
        │         ▼  (optional, if a phone was captured)      │
        │    customers (created/incremented — see "Customer loyalty" below)
        │                                                   │
        │  add_order_batch()                                │ update_order_item_status()
        ▼                                                    ▼
     order_batches #2 (new items only) ──1:N──► order_items  order_item_status_history
        │                                           │
        │                       recompute_order_status()
        ▼                                           ▼
     orders.order_status ◄── derived from all non-cancelled order_items' statuses
        │  request_bill()
        ▼
     orders (BILL_REQUESTED) ── restaurant_tables (BILL_REQUESTED)
        │  apply_table_hourly_charge() / remove_table_hourly_charge()
        │  (optional, since 0036 — priced off restaurant_tables.occupied_at;
        │   not blocked at BILL_REQUESTED, unlike apply_order_discount)
        ▼
     orders.hourly_charge_amount ── folded into the taxable base by recompute_order_totals()
        │  generate_invoice()
        ▼
     invoices (UNPAID) ──1:N──► invoice_items (frozen price snapshot)
        │  record_payment() × N (partial/split)
        ▼
     payments (1:N per invoice) ──► invoices.payment_status → PAID
        │             │  (on every payment, since 0034)
        │             ▼
        │        customers.total_spent += amount (if orders.customer_id is set)
        │  (on full payment)
        ▼
     orders (COMPLETED) + deduct_inventory_for_order() (idempotent)
        │  close_table()
        ▼
     restaurant_tables (AVAILABLE again)
```

## The QR self-ordering lifecycle

A customer-submitted request is never written straight into `orders` — it sits in its
own table until a staff member reviews it, at which point it's handed to the *same*
RPCs a staff-entered order would use:

```
(customer scans the table's QR code — resolve_table_by_qr() validates qr_token)
        │  submit_customer_order_request()
        ▼
  customer_order_requests (PENDING) ── notifications → SERVICE/RESTRODESK/ADMIN
        │
        │  staff reviews on the Tables page
        ├─ reject_customer_order_request(reason) ──► customer_order_requests (REJECTED)
        │
        └─ approve_customer_order_request()
                │  table already has an active order?
                ├─ yes ─► add_order_batch(existing_order_id, items)
                └─ no  ─► create_order_with_items(table_id, ..., items)
                ▼
     customer_order_requests (APPROVED, order_id set) ──► orders (OPEN/IN_PROGRESS/...)
                                                            follows the normal lifecycle above
```

If the request carried a `customer_phone` (added `0034`, optional on the QR order
form), `approve_customer_order_request()` links the resulting order to `customers`
the same way `link_order_to_customer()` does for a staff-entered order — but only on
approval, not on submission, since a rejected request should never count as a visit.

The approving staff member's own `auth.uid()` is attributed to the resulting order
(the nested RPC calls don't change that), and all pricing/availability validation
happens exactly once, inside `create_order_with_items`/`add_order_batch`'s existing
call to `insert_priced_order_items` — the request's stored `items` jsonb is handed to
them unvalidated and unpriced. The customer's browser polls
`get_customer_order_request_status()` (gated by `request_token`, not just the row id)
to watch Pending → Approved/Rejected.

## The hotel booking lifecycle

A booking can start from the public booking website (no login) or be entered by
HotelDesk staff for a walk-in/phone guest; either way it moves through the same
status machine, with payments attachable at any point before it's fully paid:

```
(guest browses /rooms, picks dates — check_room_availability() per room)
        │  create_room_booking()  [anon, rate-limited]
        ▼
  room_bookings (PENDING, source=WEBSITE) ── notifications → HOTELDESK/ADMIN
        │  (also links/creates a customers row by guest_phone, since 0034)
        │
        │  staff reviews on the Bookings page
        ├─ cancel_room_booking(reason)  ──────────────────────► room_bookings (CANCELLED)
        │
        └─ confirm_room_booking() ──► room_bookings (CONFIRMED)
                │  guest arrives
                ├─ cancel_room_booking(reason) ───────────────► room_bookings (CANCELLED)
                └─ check_in_room_booking() ──► room_bookings (CHECKED_IN)
                        │  guest departs
                        └─ check_out_room_booking() ──► room_bookings (CHECKED_OUT)

  record_room_booking_payment() × N (partial/split, idempotent) ──► room_bookings.payment_status
                                                                      UNPAID → PARTIALLY_PAID → PAID
                                                                      (+ customers.total_spent, since 0034)
```

`record_room_booking_payment()` can be called at any status up to `CHECKED_OUT`
(there's no requirement to be `CHECKED_IN` before paying, unlike the restaurant
billing flow's `request_bill` → `generate_invoice` ordering) — it simply caps the
running total at `room_bookings.total_amount`. The guest's own browser never holds
a durable session; to check status later they re-authenticate with
`booking_reference` + `guest_phone` via `get_room_booking_status()`, the hotel
equivalent of the QR flow's `request_token`.

Key relationships enforced by foreign keys + constraints, not just application logic:

- `room_bookings.room_id → rooms.id` (`on delete restrict` — a room with booking
  history can't be deleted).
- `room_booking_payments.booking_id → room_bookings.id` (`on delete cascade`).
- `notifications.related_booking_id → room_bookings.id` (`on delete set null`).
- `room_bookings.customer_id → customers.id` (`on delete set null`, added `0033`).

- `orders.table_id → restaurant_tables.id`, but only for `DINE_IN` orders
  (`check (order_type = 'DINE_IN' or table_id is null)`).
- `orders.customer_id → customers.id` (`on delete set null`, added `0033`).
- `table_hourly_rates.restaurant_id → restaurants.id` (`on delete cascade`,
  added `0036`) — see
  [Per-hour table occupancy charge](#per-hour-table-occupancy-charge) below.
  `orders.table_id` (already listed above) is what `apply_table_hourly_charge`
  reads `restaurant_tables.occupied_at` through; there is no direct FK from
  `orders` to `table_hourly_rates` — the chosen rate is copied onto
  `orders.hourly_rate` as a plain value, not a foreign key, so deleting a
  preset later never touches an order that already used it.
- `order_items.order_batch_id → order_batches.id → order_items.order_id`'s own
  `order_id` — an item is always traceable to exactly one batch and one order; both
  also carry the order's `restaurant_id` directly (denormalized, trigger-filled).
- `invoices.order_id` is `unique` — exactly one invoice per order, ever (re-issuing
  isn't modeled as a new row; a correction would be a future "credit note" feature).
- `payments.invoice_id → invoices.id`, many payments per invoice (partial/split).
- `payment_refunds.payment_id → payments.id` — a refund always traces back to the
  specific payment it reverses, not just "the invoice."

## Customer loyalty: one profile across both lines of business

`customers` (added `0033_customers.sql`) is the one entity in this schema that both
`orders` and `room_bookings` point at, deliberately — a guest who both dines and
stays is meant to resolve to the **same** row, keyed by `(restaurant_id, phone)`:

```
orders ──customer_id──┐
                       ▼
                  customers (visit_count, total_spent, first_seen_at, last_visit_at)
                       ▲
room_bookings ─customer_id─┘
```

Both FKs are nullable `on delete set null` — a phone is optional everywhere it's
captured (the dine-in order dialog, the QR order form, a room booking), so most of
this schema's existing data has no `customers` row to point at, and that's fine.
See [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#customer-loyalty--repeat-visits-0033_customerssql-0034_customer_visit_linkingsql)
for the full write path (`upsert_customer_visit`/`add_customer_spend`, and which of
the lifecycles above call them) and
[RLS_POLICIES.md](./RLS_POLICIES.md#customer-loyalty-customers) for who can read/write
the table directly versus through those `SECURITY DEFINER` functions.

## Per-hour table occupancy charge

`table_hourly_rates` (added `0036_table_hourly_charge.sql`) is a simple
one-to-many preset list hanging off `restaurants`, with no further relationships
of its own:

```
restaurants
  └─ table_hourly_rates (rate presets, ADMIN-managed)

restaurant_tables.occupied_at (stamped/cleared by set_table_occupied_at trigger)
        │  apply_table_hourly_charge(order_id, rate)
        ▼
orders.hourly_rate / hourly_occupied_hours / hourly_charge_amount
        │  recompute_order_totals() folds hourly_charge_amount into the taxable base
        │  generate_invoice()
        ▼
invoices.hourly_rate_snapshot / hourly_occupied_hours_snapshot / hourly_charge_amount_snapshot
```

`p_hourly_rate` passed to `apply_table_hourly_charge` is **not** validated
against `table_hourly_rates` — the preset table exists only so a staff UI has
something to list, not as a server-side whitelist. There is accordingly no FK
from `orders` to `table_hourly_rates`; the rate is copied onto
`orders.hourly_rate` as a plain numeric value, so deleting or changing a preset
later never retroactively affects an order (or, downstream, an invoice) that
already applied one — the same "frozen snapshot" principle used everywhere
else in this schema (see
[Menu pricing vs. historical invoices](#menu-pricing-vs-historical-invoices)
below). See
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#per-hour-table-occupancy-charge-0036_table_hourly_chargesql)
and [RLS_POLICIES.md](./RLS_POLICIES.md#per-hour-table-occupancy-charge-table_hourly_rates)
for the table shape and policies.

## Menu pricing vs. historical invoices

`menu_items.base_price` / `menu_item_variants.price` can change at any time via the
admin menu management screens (a later phase). This never affects:

- an existing `order_items` row (its `unit_price` was captured at order time), or
- an existing `invoices`/`invoice_items` row (captured again, independently, at
  invoice-generation time, along with the restaurant's tax/service-charge percentages
  as they stood *then*).

This is what makes historical invoices immutable with respect to later menu or
settings edits, per spec section 11.

## Inventory consumption

`recipes` is the many-to-many join between `menu_items` and `inventory_ingredients`
(with a `quantity_required` per unit sold). When an order is fully paid,
`deduct_inventory_for_order()` walks every non-cancelled `order_items` row, joins to
`recipes` on `menu_item_id`, and writes one `inventory_transactions` row per
`(order_item, ingredient)` pair — guarded by a partial unique index so re-running the
deduction (e.g. if `record_payment` were ever retried) is a no-op rather than a double
deduction.
