# API Documentation

This project has no REST/GraphQL API of its own. The "API" is Supabase's
auto-generated PostgREST layer (plain table reads/writes, governed by RLS — see
[RLS_POLICIES.md](./RLS_POLICIES.md)) plus a set of atomic RPC functions for
multi-step workflows, defined across
`supabase/migrations/0009_rpc_functions.sql`, `0010_table_lifecycle_and_enhancements.sql`,
`0012_reserved_table_ordering.sql`, `0013_customer_qr_ordering.sql`, `0015` (extends
FRONTDESK billing/inventory access), `0016` (rate limiting), and `0017` (client error
logging) (`0011`/`0014` reconcile the `FRONTDESK` role into several of these but
introduce no new RPC — see
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#what-changed-after-0013)):

**Authenticated staff RPCs** (callable only by a signed-in profile; each does its own
role check inside, not just RLS):

- `create_restaurant_and_owner` — bootstraps a new restaurant + its OWNER.
- `create_order_with_items` — WAITER/FRONTDESK/OWNER/ADMIN. Seats a `DINE_IN` order on
  an `AVAILABLE` **or `RESERVED`** table (the latter since `0012`).
- `add_order_batch` — WAITER/FRONTDESK/OWNER/ADMIN. Adds a new kitchen ticket to an
  existing order without resending earlier items.
- `update_order_item_status` — CHEF/WAITER/FRONTDESK/OWNER/ADMIN, each restricted to
  the status transitions their role is allowed (e.g. WAITER/FRONTDESK may only mark
  `READY → SERVED`).
- `request_bill` — WAITER/FRONTDESK/OWNER/ADMIN.
- `apply_order_discount` — WAITER/FRONTDESK/OWNER/ADMIN may *apply* an existing
  discount; only OWNER/ADMIN can define one (that's a plain table write via
  `services/billing.ts`, not an RPC).
- `close_table` — WAITER/FRONTDESK/OWNER/ADMIN. Resets a table with no unsettled
  orders back to `AVAILABLE`.
- `hold_order_and_release_table` / `resume_held_order` — WAITER/FRONTDESK/OWNER/ADMIN.
  Customer steps out before paying; the table is freed immediately and the order
  resumes (optionally on a different table) later.
- `merge_tables` — WAITER/FRONTDESK/OWNER/ADMIN. Combines a secondary table's order
  into a primary one and frees the secondary table.
- `transfer_order_table` — WAITER/FRONTDESK/OWNER/ADMIN. Moves an order to a
  different `AVAILABLE` table.
- `force_close_order` — **OWNER/ADMIN only.** Manager write-off of an order with an
  outstanding balance; never granted to WAITER/FRONTDESK.
- `generate_invoice` / `record_payment` / `process_refund` / `record_purchase` —
  **OWNER/ADMIN/FRONTDESK** as of `0015` (FRONTDESK handles cashier/billing duties
  day to day); still no WAITER/CHEF access.
- `regenerate_table_qr_token` — **OWNER/ADMIN only.** Rotates a table's QR
  "credential"; the old printed code stops working immediately.
- `approve_customer_order_request` / `reject_customer_order_request` —
  WAITER/FRONTDESK/OWNER/ADMIN. Approval doesn't reimplement order creation — it
  calls `create_order_with_items`/`add_order_batch` directly with the request's
  stored items.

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
  reviewable by OWNER/ADMIN. Never throws back to the caller.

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
| `services/staff.ts` | staff profile reads, invokes the `create-staff` Edge Function (now also accepts `FRONTDESK`) |
| `services/reports.ts` | aggregate/report reads (sales, inventory, etc.) |
| `services/notifications.ts` | notification reads/marking read |
| `services/settings.ts` | restaurant settings reads/updates |
| `services/audit.ts` | audit log reads |
| `services/customerRequests.ts` | staff side of QR self-ordering — `listPendingCustomerRequests`, `approve_customer_order_request`, `reject_customer_order_request` |
| `services/customerOrdering.ts` | public/anonymous side of QR self-ordering — `resolve_table_by_qr`, `submit_customer_order_request`, `get_customer_order_request_status`, plus re-exporting `listCategories`/`listMenuItemsWithOptions` from `services/menu.ts` for the public menu browser |

Components call these service functions through TanStack Query hooks (queries and
mutations), so loading/error/caching states are handled consistently across every
dashboard — and, for the two `customer*` services above, the public ordering page too.

## Edge Functions

| Function | Purpose |
|---|---|
| `create-staff` (`supabase/functions/create-staff`) | Creates an `auth.users` + `profiles` row for a new staff member (`ADMIN`/`WAITER`/`FRONTDESK`/`CHEF`). Runs server-side with the service-role key because `auth.admin.createUser()` is not reachable from the browser client. Deploy with `supabase functions deploy create-staff`. |

## Realtime

Live-updating views (kitchen order queue, table status boards, notifications) use
Supabase Realtime's Postgres Changes feature via `src/hooks/useRealtimeTable.ts`
rather than polling. The Tables page's pending-self-order badge and the customer's
status page use plain interval polling instead (see
[SETUP_GUIDE.md](./SETUP_GUIDE.md)).
