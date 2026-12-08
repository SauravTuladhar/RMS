# Database Schema

Source of truth: `supabase/migrations/0001` through `0009`. This document is a
table-by-table reference generated from those migrations; if the two ever disagree,
the SQL wins.

All tables use `uuid` primary keys (`gen_random_uuid()`), `NUMERIC` for every monetary
column, and `created_at`/`updated_at timestamptz` columns kept current by the shared
`set_updated_at()` trigger. Multi-tenancy is enforced throughout via `restaurant_id`
(see [DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md) and
[RLS_POLICIES.md](./RLS_POLICIES.md)).

## Enums (`0001_extensions_and_helpers.sql`, `0006`, `0007`)

| Enum | Values |
|---|---|
| `app_role` | `OWNER`, `ADMIN`, `WAITER`, `CHEF` |
| `order_type` | `DINE_IN`, `TAKEAWAY`, `DELIVERY` |
| `order_status` | `OPEN`, `IN_PROGRESS`, `READY`, `SERVED`, `BILL_REQUESTED`, `COMPLETED`, `CANCELLED` |
| `order_item_status` | `NEW`, `ACCEPTED`, `PREPARING`, `READY`, `SERVED`, `CANCELLED` |
| `table_status` | `AVAILABLE`, `OCCUPIED`, `RESERVED`, `BILL_REQUESTED`, `CLEANING` |
| `payment_method` | `CASH`, `CARD`, `ESEWA`, `KHALTI`, `BANK_TRANSFER`, `OTHER` |
| `payment_status` | `UNPAID`, `PARTIALLY_PAID`, `PAID`, `REFUNDED` |
| `discount_type` | `PERCENTAGE`, `FIXED_AMOUNT` |
| `inventory_transaction_type` | `PURCHASE`, `CONSUMPTION`, `ADJUSTMENT`, `WASTE` |
| `expense_category` | `RENT`, `ELECTRICITY`, `WATER`, `SALARY`, `RAW_MATERIALS`, `MAINTENANCE`, `MARKETING`, `OTHER` |
| `notification_type` | `NEW_ORDER`, `ORDER_READY`, `BILL_REQUESTED`, `LOW_STOCK`, `PAYMENT_RECORDED`, `GENERAL` |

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

## Tables & menu (`0003_tables_menu.sql`)

- **restaurant_tables** — floor tables. `(restaurant_id, table_number)` unique.
  `status` is one of `table_status`.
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

See [RLS_POLICIES.md](./RLS_POLICIES.md) for who can read/write each table, and
[DATABASE_SETUP.md](./DATABASE_SETUP.md) for how to stand this schema up on a real
Supabase project.
