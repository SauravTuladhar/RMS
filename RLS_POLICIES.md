# Row Level Security Policies

Source of truth: `supabase/migrations/0008_rls_policies.sql` and the RPCs in
`0009_rpc_functions.sql`. This document explains the *why* behind each policy group.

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

For `orders`, `order_batches`, and `order_items`, **WAITER and CHEF get SELECT only**
at the table level — no direct INSERT/UPDATE grant. Every state-changing action they
take (submit an order, add items, progress an item's status, request a bill) goes
through a `SECURITY DEFINER` RPC in `0009_rpc_functions.sql`. Those RPCs:

1. Run with the table owner's privileges, so they are **not** subject to the
   WAITER/CHEF-excluding table policies above — RLS isn't in their way.
2. Do their own explicit authorization check at the top (`is_active_staff(...)`),
   so bypassing RLS does not mean bypassing authorization.
3. Centralize every validation rule (legal status transitions, price lookups,
   idempotency, table availability) in one auditable place instead of splitting it
   between RLS policies and client-side logic, which is exactly what spec sections 18
   and 20 ask for ("never trust role info from the client", "use idempotency for
   financial/order operations").

OWNER/ADMIN keep a direct table-level write grant on these three tables (for
corrections via the admin dashboard in a later phase), in addition to being able to
call every RPC.

The one exception is `order_items.status`: a defense-in-depth trigger
(`order_items_protect_fields`) additionally guarantees that even if a CHEF-attributed
update reaches the table (e.g. a future direct policy change), only `status` can
change — price, quantity, name, and which order/batch it belongs to cannot.

## Per-table summary

| Table | SELECT | INSERT/UPDATE/DELETE |
|---|---|---|
| `restaurants` | any active staff of that restaurant | OWNER/ADMIN update only; created via `create_restaurant_and_owner()` RPC, never a raw insert |
| `profiles` | self, or OWNER/ADMIN of the same restaurant | self may update own non-sensitive fields; only OWNER/ADMIN may change `role`/`restaurant_id`/`is_active` (enforced by the `profiles_prevent_privilege_escalation` trigger, which blocks even a self-update of those columns) |
| `restaurant_settings` | any active staff (waiter cart needs the tax %) | OWNER/ADMIN only |
| `restaurant_tables` | any active staff | OWNER/ADMIN direct; WAITER changes status only via the order RPCs (`create_order_with_items`, `close_table`, ...) |
| `menu_categories` / `menu_items` / `menu_item_variants` / `menu_item_addons` | any active staff | OWNER/ADMIN only — waiters/chefs can never touch prices, confirming spec section 18 |
| `orders` / `order_batches` / `order_items` | any active staff (restaurant-wide, for kitchen/floor coverage) | OWNER/ADMIN direct; WAITER/CHEF via RPCs only (see above) |
| `order_item_status_history` / `order_status_history` | any active staff | nobody — populated only by the `AFTER UPDATE` triggers |
| `discounts` | WAITER/OWNER/ADMIN | OWNER/ADMIN only |
| `invoices` / `invoice_items` / `payments` / `payment_refunds` | **OWNER/ADMIN only** | OWNER/ADMIN only, mostly via `generate_invoice`/`record_payment`/`process_refund`. CHEF and WAITER have **no access at all**, per spec section 18 |
| `notifications` | recipient (`recipient_id = self`) or broadcast to the caller's role | recipients may mark their own notification read; creation is RPC/trigger-only |
| `inventory_ingredients` / `suppliers` / `purchases` / `recipes` | OWNER/ADMIN only | OWNER/ADMIN only |
| `inventory_transactions` | OWNER/ADMIN only | system only, via `deduct_inventory_for_order()` |
| `expenses` | OWNER/ADMIN only | OWNER/ADMIN only |
| `audit_logs` | OWNER/ADMIN only | system only, via `write_audit_log()` |

## Defense-in-depth triggers (beyond row visibility)

- **`profiles_prevent_privilege_escalation`** — blocks any change to `role`,
  `restaurant_id`, or `is_active` unless the actor is an active OWNER/ADMIN of that
  restaurant. Without this, the `profiles_update_self` policy (which lets a user edit
  their *own* row for legitimate reasons like changing their phone number) would also
  let them silently promote themselves to OWNER.
- **`order_items_protect_fields`** — a CHEF-attributed update may only ever change
  `status`.
- **`orders_prevent_terminal_status_change`** — once an order is `COMPLETED` or
  `CANCELLED`, its status can never change again (checked before every update,
  including from within the RPCs — none of them ever attempt to leave a terminal
  state, so this never collides with legitimate traffic).

## Cross-restaurant isolation

Every policy's `USING`/`WITH CHECK` clause goes through `is_active_staff`, which joins
against the caller's *own* `profiles.restaurant_id` — there is no code path where a
restaurant ID is taken from client input and trusted directly. Combined with the
`restaurants` table having no cross-tenant foreign keys (see
[DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md)), a user authenticated for
Restaurant A can never read or write a row belonging to Restaurant B, regardless of
which ID they put in a request.
