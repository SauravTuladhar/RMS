# Database Setup

This project has **no live Supabase project connected yet** — everything under
`supabase/` is version-controlled SQL waiting to be applied. This walks through
standing it up.

## 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com), create an account/org, and create a new
   project. Note its **Project URL** and **anon public key** (Project Settings → API).
2. Copy `.env.example` to `.env` and fill in those two values:
   ```
   VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
   Never commit `.env` (it's gitignored) and never put the **service role** key in
   this file or anywhere in frontend code.

## 2. Install the Supabase CLI and link the project

```bash
npm install -g supabase
supabase login
supabase link --project-ref <your-project-ref>   # found in the project URL / settings
```

## 3. Apply the migrations

```bash
supabase db push
```

This runs every file in `supabase/migrations/` **in order** (currently `0001` →
`0027`): extensions/enums → core tenancy → tables/menu → orders → billing →
inventory/expenses → notifications/audit → RLS policies → RPC functions →
table-lifecycle enhancements (hold/merge/force-close) → FRONTDESK role →
reserved-table ordering → QR self-ordering → ... → the hotel module (rooms,
bookings, HOTELDESK role) → the WAITER/FRONTDESK → SERVICE/RESTRODESK role rename →
... → the OWNER → ADMIN role merge. See the table below for the full, current list.

To instead apply them against a local Supabase instance for development:

```bash
supabase start        # spins up local Postgres + Auth + Studio via Docker
supabase db reset      # applies all migrations + supabase/seed.sql to the local DB
```

(`supabase db reset` runs `seed.sql` automatically; against a *remote* project, run it
manually once via `supabase db execute -f supabase/seed.sql` or paste it into the SQL
editor.)

## 4. Seed development data

`supabase/seed.sql` creates one restaurant ("Momo Palace") with tables, menu
categories/items/variants/add-ons, discounts, a supplier, and some inventory
ingredients — everything except user profiles (a profile's `id` must match a real row
in `auth.users`, which only exists once someone has signed up).

## 5. Create your first user (Admin)

1. In the app (once auth is built in a later phase) or via Supabase Studio → 
   Authentication → Users → "Add user", sign up/create a user with an email + password.
2. While signed in as that user, call the bootstrap RPC once. Since `0035`, this
   also requires a valid, active signup code from `public.signup_codes` (seeded
   with `'Create Business'`). **Positional order matters here and is easy to get
   wrong**: `p_signup_code` is declared *before* the defaulted `p_phone` (Postgres
   requires non-default parameters to precede defaulted ones — see
   [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md#signup-access-control-0035_signup_access_codesql)),
   so the 4th positional argument is `p_phone`, not the code. Prefer named
   notation, which is order-independent and matches how the app's own signup
   pages call this RPC:
   ```sql
   select public.create_restaurant_and_admin(
     p_restaurant_name => 'Momo Palace',
     p_full_name => 'Your Name',
     p_signup_code => 'Create Business',
     p_phone => '+977-9800000000'
   );
   -- equivalent positionally (note the code comes 3rd, phone 4th):
   select public.create_restaurant_and_admin('Momo Palace', 'Your Name', 'Create Business', '+977-9800000000');
   ```
   This creates a *new* restaurant and makes the caller its ADMIN. If you want this
   user attached to the restaurant the seed script already created instead, run this
   as that user after confirming you don't want a second restaurant:
   ```sql
   update public.profiles
   set restaurant_id = (select id from public.restaurants where name = 'Momo Palace')
   where id = auth.uid();
   ```
   (Only an ADMIN of the *target* restaurant — or the user acting on their own
   still-unassigned profile — can do this; see `profiles_prevent_privilege_escalation`
   in [RLS_POLICIES.md](./RLS_POLICIES.md).)
3. Subsequent staff (`ADMIN`/`SERVICE`/`RESTRODESK`/`CHEF`/`HOTELDESK`) are created by
   an ADMIN from `/admin/staff`. Because creating an `auth.users` row requires the Supabase Admin API
   (which needs the service role key), this must go through a server-side Edge
   Function — never the frontend — which:
   - calls `supabase.auth.admin.createUser(...)` with the service role key, then
   - inserts the matching `public.profiles` row with the assigned `role` and
     `restaurant_id`.
   This is `supabase/functions/create-staff` (see [API_DOCUMENTATION.md](./API_DOCUMENTATION.md));
   deploy it with `supabase functions deploy create-staff` before staff creation will
   work against a live project.

## 6. Regenerate TypeScript types from the live schema (optional but recommended)

`src/integrations/supabase/types.ts` is currently **hand-written** to match the
migrations exactly, since there's no live project to generate against. Once one
exists, regenerate it for certainty:

```bash
supabase gen types typescript --project-id <your-project-ref> > src/integrations/supabase/types.ts
```

Diff the result against the hand-written version before committing — the application
code assumes the exact shape documented in
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).

## Migration order (for reference)

| File | Contents |
|---|---|
| `0001_extensions_and_helpers.sql` | extensions, `set_updated_at()`, core enums |
| `0002_core_restaurant.sql` | `restaurants`, `profiles`, `restaurant_settings` |
| `0003_tables_menu.sql` | `restaurant_tables`, menu categories/items/variants/add-ons |
| `0004_orders.sql` | `orders`, `order_batches`, `order_items`, history tables |
| `0005_billing.sql` | `discounts`, `invoices`, `invoice_items`, `payments`, `payment_refunds` |
| `0006_inventory_expenses.sql` | inventory + suppliers/purchases/recipes, `expenses` |
| `0007_notifications_audit.sql` | `notifications`, `audit_logs`, `write_audit_log()` |
| `0008_rls_policies.sql` | helper functions, defense-in-depth triggers, every RLS policy |
| `0009_rpc_functions.sql` | every atomic operation (order creation, billing, payments, inventory) |
| `0010_table_lifecycle_and_enhancements.sql` | hold/resume a table, merge tables, force-close (write-off), transfer-table RPC, `WRITTEN_OFF` order status |
| `0011_frontdesk_role.sql` | adds the `FRONTDESK` role everywhere `WAITER` was allow-listed for an operational (non-setup, non-billing) action |
| `0012_reserved_table_ordering.sql` | lets `create_order_with_items` seat a `RESERVED` table the same way it seats an `AVAILABLE` one |
| `0013_customer_qr_ordering.sql` | `restaurant_tables.qr_token`, `customer_order_requests`, public menu-read policies, and the five QR self-ordering RPCs |
| `0014_reconcile_frontdesk_rollout_and_qr_ordering.sql` | reconciliation — re-applies the real, current bodies of RPCs `0011`-`0013` touched, since production drift meant some of what they claimed hadn't fully taken effect |
| `0015_frontdesk_billing_inventory_expenses.sql` | gives `FRONTDESK` the same Billing/Inventory/Expenses access as `OWNER`/`ADMIN` |
| `0016_rate_limit_anon_ordering_rpcs.sql` | `rpc_rate_limits`, `enforce_rate_limit()`, applied to the three RPCs granted to `anon` |
| `0017_client_error_logs.sql` | `client_error_logs`, `log_client_error()` — durable storage for frontend `ErrorBoundary`/catch-block failures |
| `0018_fix_ready_notification_null_waiter.sql` | notification fix — an unassigned order's "item ready" notification no longer errors on a null waiter |
| `0019_frontdesk_profiles_read.sql` | lets `FRONTDESK` read `profiles` within its own restaurant |
| `0020_notification_coverage_fixes.sql` | notification coverage fixes (roles missing from a broadcast that should have received one) |
| `0021_hoteldesk_role_and_booking_enum.sql` | adds the `HOTELDESK` role and the `NEW_BOOKING` notification type |
| `0022_hotel_rooms_and_bookings.sql` | `rooms`, `room_bookings`, `room_booking_payments`, the hotel staff RPCs, and the public (`anon`) booking-site RPCs |
| `0023_rename_waiter_and_frontdesk_roles.sql` | renames the `app_role` enum values `WAITER` → `SERVICE` and `FRONTDESK` → `RESTRODESK`, reissuing every function/policy with the old literal hardcoded |
| `0024_restaurant_logo_storage.sql` | Storage bucket + policy for restaurant logos |
| `0025_merge_owner_role_into_admin.sql` | moves every `OWNER` profile to `ADMIN`; replaces `create_restaurant_and_owner()` with `create_restaurant_and_admin()` |
| `0026_fix_discount_select_and_allow_clear_after_bill.sql` | discount-select and table-clear-after-bill bug fixes |
| `0027_fix_held_order_table_id_collision.sql` | detaches a held order's `table_id` so it can't collide with a table being reseated while the order is on hold |
| `0035_signup_access_code.sql` | adds `signup_codes` (internal-only, zero RLS policies, seeded with one code); `create_restaurant_and_admin` now requires a matching, active `p_signup_code` |

## What has **not** been tested yet

This phase only produced the SQL files — they have not been run against a live
Postgres instance (no Supabase project exists yet). Before relying on this schema:

- Run `supabase db push` (or `supabase start` + `supabase db reset`) and confirm it
  applies cleanly end-to-end.
- Manually exercise at least one RPC (`create_order_with_items`, then
  `update_order_item_status`, `request_bill`, `generate_invoice`, `record_payment`) as
  a seeded user of each role, and confirm RLS blocks what it should (e.g. a CHEF
  querying `invoices` gets zero rows, not an error — that's expected RLS behavior, not
  a bug).
- This repository's own anonymous QR self-ordering flow (`0013`) has never been run
  against a live project either. Exercise it specifically with the **anon key** (not a
  signed-in session): open a table's QR link from Admin's Tables page in an
  incognito/signed-out browser, submit an order, confirm a SERVICE/RESTRODESK staffer
  sees a "Review order" badge on that table, approve it, and confirm the request's
  status page flips to Approved. Also confirm `regenerate_table_qr_token()`
  immediately invalidates the old link. The same applies to the hotel booking flow
  (`0021`/`0022`): book a room anonymously from `/book`, confirm HotelDesk sees the
  pending booking and can confirm/check-in/check-out/record a payment, and confirm
  the guest can look their booking up again via `/restaurant` (or wherever the
  booking-status lookup is surfaced) with their reference + phone number.
