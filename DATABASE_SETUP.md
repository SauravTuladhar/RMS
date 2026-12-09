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

This runs every file in `supabase/migrations/` **in order** (`0001` → `0013`):
extensions/enums → core tenancy → tables/menu → orders → billing →
inventory/expenses → notifications/audit → RLS policies → RPC functions →
table-lifecycle enhancements (hold/merge/force-close) → FRONTDESK role →
reserved-table ordering → QR self-ordering.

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

## 5. Create your first user (Owner)

1. In the app (once auth is built in a later phase) or via Supabase Studio → 
   Authentication → Users → "Add user", sign up/create a user with an email + password.
2. While signed in as that user, call the bootstrap RPC once:
   ```sql
   select public.create_restaurant_and_owner('Momo Palace', 'Your Name', '+977-9800000000');
   ```
   This creates a *new* restaurant and makes the caller its OWNER. If you want this
   user attached to the restaurant the seed script already created instead, run this
   as that user after confirming you don't want a second restaurant:
   ```sql
   update public.profiles
   set restaurant_id = (select id from public.restaurants where name = 'Momo Palace')
   where id = auth.uid();
   ```
   (Only an OWNER/ADMIN of the *target* restaurant — or the user acting on their own
   still-unassigned profile — can do this; see `profiles_prevent_privilege_escalation`
   in [RLS_POLICIES.md](./RLS_POLICIES.md).)
3. Subsequent staff (WAITER/CHEF/ADMIN/FRONTDESK) are created by an OWNER/ADMIN from
   `/admin/staff`. Because creating an `auth.users` row requires the Supabase Admin API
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
  incognito/signed-out browser, submit an order, confirm a WAITER/FRONTDESK sees a
  "Review order" badge on that table, approve it, and confirm the request's status
  page flips to Approved. Also confirm `regenerate_table_qr_token()` immediately
  invalidates the old link.
