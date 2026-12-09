# API Documentation

This project has no REST/GraphQL API of its own. The "API" is Supabase's
auto-generated PostgREST layer (plain table reads/writes, governed by RLS — see
[RLS_POLICIES.md](./RLS_POLICIES.md)) plus a set of atomic RPC functions for
multi-step workflows, all defined in
`supabase/migrations/0009_rpc_functions.sql` (and extended in
`0010_table_lifecycle_and_enhancements.sql`):

- `create_restaurant_and_owner`
- `create_order_with_items`
- `add_order_batch`
- `update_order_item_status`
- `request_bill`
- `apply_order_discount`
- `generate_invoice`
- `record_payment`
- `close_table`
- `process_refund`

Each RPC is documented inline at its definition in that migration file (parameters,
return shape, and the invariants it enforces, e.g. status transitions or
multi-tenancy checks).

## Frontend access: the `services/` layer

The frontend never calls `supabase.from(...)` or `supabase.rpc(...)` directly from
components. Each domain has a thin wrapper in `src/services/` that calls the
Supabase client and returns typed results:

| Service | Wraps |
|---|---|
| `services/orders.ts` | `create_order_with_items`, `add_order_batch`, `update_order_item_status`, order/order-item reads |
| `services/billing.ts` | `request_bill`, `apply_order_discount`, `generate_invoice`, `record_payment`, `process_refund`, invoice/payment reads |
| `services/tables.ts` | `close_table`, table reads/updates |
| `services/menu.ts` | menu items + categories CRUD |
| `services/inventory.ts` | inventory item CRUD and stock adjustments |
| `services/expenses.ts` | expense CRUD |
| `services/staff.ts` | staff profile reads, invokes the `create-staff` Edge Function |
| `services/reports.ts` | aggregate/report reads (sales, inventory, etc.) |
| `services/notifications.ts` | notification reads/marking read |
| `services/settings.ts` | restaurant settings reads/updates |
| `services/audit.ts` | audit log reads |

Components call these service functions through TanStack Query hooks (queries and
mutations), so loading/error/caching states are handled consistently across the
three dashboards.

## Edge Functions

| Function | Purpose |
|---|---|
| `create-staff` (`supabase/functions/create-staff`) | Creates an `auth.users` + `profiles` row for a new staff member. Runs server-side with the service-role key because `auth.admin.createUser()` is not reachable from the browser client. Deploy with `supabase functions deploy create-staff`. |

## Realtime

Live-updating views (kitchen order queue, table status boards, notifications) use
Supabase Realtime's Postgres Changes feature via `src/hooks/useRealtimeTable.ts`
rather than polling.
