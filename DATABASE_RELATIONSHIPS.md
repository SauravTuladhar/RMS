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
  └─ orders
  └─ notifications
  └─ expenses
  └─ audit_logs
  └─ client_error_logs   (restaurant_id nullable — unresolvable for some anon/QR errors)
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
        │  generate_invoice()
        ▼
     invoices (UNPAID) ──1:N──► invoice_items (frozen price snapshot)
        │  record_payment() × N (partial/split)
        ▼
     payments (1:N per invoice) ──► invoices.payment_status → PAID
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
  customer_order_requests (PENDING) ── notifications → WAITER/FRONTDESK/OWNER/ADMIN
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

The approving staff member's own `auth.uid()` is attributed to the resulting order
(the nested RPC calls don't change that), and all pricing/availability validation
happens exactly once, inside `create_order_with_items`/`add_order_batch`'s existing
call to `insert_priced_order_items` — the request's stored `items` jsonb is handed to
them unvalidated and unpriced. The customer's browser polls
`get_customer_order_request_status()` (gated by `request_token`, not just the row id)
to watch Pending → Approved/Rejected.

Key relationships enforced by foreign keys + constraints, not just application logic:

- `orders.table_id → restaurant_tables.id`, but only for `DINE_IN` orders
  (`check (order_type = 'DINE_IN' or table_id is null)`).
- `order_items.order_batch_id → order_batches.id → order_items.order_id`'s own
  `order_id` — an item is always traceable to exactly one batch and one order; both
  also carry the order's `restaurant_id` directly (denormalized, trigger-filled).
- `invoices.order_id` is `unique` — exactly one invoice per order, ever (re-issuing
  isn't modeled as a new row; a correction would be a future "credit note" feature).
- `payments.invoice_id → invoices.id`, many payments per invoice (partial/split).
- `payment_refunds.payment_id → payments.id` — a refund always traces back to the
  specific payment it reverses, not just "the invoice."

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
