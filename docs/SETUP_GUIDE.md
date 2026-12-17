# Setup Guide

Full local setup for running the app with authentication and all role-based
dashboards (Admin, Service, RestroDesk, Chef, HotelDesk) plus the public QR
self-ordering page and the public hotel/menu site. For the database schema itself,
see [DATABASE_SETUP.md](./DATABASE_SETUP.md) first — the steps below assume that's
done. For how to actually *use* the running app once it's up, see
[USER_GUIDE.md](./USER_GUIDE.md).

This doc covers both running this project locally against its own Supabase project,
and standing up a completely separate instance (new repo, new Supabase project, new
Vercel project) for a different client — see
[§7](#7-deploying-a-separate-instance-for-a-new-client) for the latter.

## 1. Environment variables

```bash
cp .env.example .env
```

| Variable | Where to find it |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project → Settings → API → Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase project → Settings → API → anon/public key |

Both are safe to expose to the browser (RLS enforces access control server-side —
see [RLS_POLICIES.md](./RLS_POLICIES.md)). Never put the service-role key in `.env`;
it's only used server-side by the `create-staff` Edge Function.

## 2. Install and run

```bash
nvm use
npm install
npm run dev
```

## 3. First Admin account

Sign up at `/signup`, then complete `/complete-setup` to create the restaurant and
its Admin profile (this calls the `create_restaurant_and_admin` RPC — see
[API_DOCUMENTATION.md](./API_DOCUMENTATION.md)). `OWNER` was a separate role
originally, but migration `0025_merge_owner_role_into_admin.sql` merged it into
`ADMIN` and dropped the old `create_restaurant_and_owner` RPC — `OWNER` still exists
in the `app_role` enum only so old rows/exhaustive switches don't break; no new
profile is ever created with it. The signed-in user is redirected to
`/admin/dashboard` once their profile exists.

## 4. Adding staff (Admin/Service/RestroDesk/Chef/HotelDesk logins)

From `/admin/staff`, the Admin creates staff logins for any of `ADMIN`, `SERVICE`,
`RESTRODESK`, `CHEF`, or `HOTELDESK`. This calls the `create-staff` Supabase Edge
Function (`supabase/functions/create-staff`), which needs the service-role key (it's
auto-injected into every Edge Function — nothing to configure) and must be deployed
separately:

```bash
supabase functions deploy create-staff
```

The function generates a temporary password for the new staff member; share it with
them out of band so they can log in and (eventually) change it.

## 5. Role-based routing

Each role lands on its own dashboard after login (`src/routes/roleHome.ts`):

| Role | Home route | Nav (`src/routes/navItems.ts`) |
|---|---|---|
| ADMIN | `/admin/dashboard` | Dashboard, Orders, Billing, Tables, Menu, Categories, Staff, Reports, Inventory, Expenses, Hotel Rooms, Hotel Bookings, Settings, Notifications, Error Log |
| SERVICE | `/service/dashboard` | Dashboard, Tables, Orders, Menu, Notifications |
| RESTRODESK | `/restrodesk/dashboard` | Dashboard, Tables, Orders, Billing, Menu, Inventory, Expenses, Notifications — mounts the same `features/service/*` and `features/admin/*` page components as SERVICE/ADMIN rather than having its own feature folder (see [CLAUDE.md](../CLAUDE.md)), just with Billing/Inventory/Expenses added and under `/restrodesk/*` |
| CHEF | `/chef/dashboard` | Dashboard, Orders, Completed, Notifications |
| HOTELDESK | `/hoteldesk/dashboard` | Dashboard, Rooms, Bookings, Notifications |

Discount application in Orders/Billing/Tables is further restricted beyond page
access: only `ADMIN` and `RESTRODESK` can apply a discount at all, and a discount
flagged "requires authorization" can only be applied by `ADMIN` (see
`apply_order_discount` in `supabase/migrations/0028_discount_authorization_and_role_restriction.sql`).

`RoleLayout` (`src/routes/RoleLayout.tsx`) enforces that a signed-in user can only
reach routes allowed for their role; `src/routes/guards.tsx` handles the
signed-out/no-profile-yet/root-redirect cases.

`/order/:tableId/:qrToken` (`src/features/customer/CustomerOrderPage.tsx`) is the one
staff-facing route that's intentionally outside `RoleLayout` entirely — no login, no
role check. It's the QR self-ordering page a customer's phone lands on; see
[USER_GUIDE.md](./USER_GUIDE.md) for the walkthrough and
[RLS_POLICIES.md](./RLS_POLICIES.md#anonymous-access-qr-self-ordering) for how its
anonymous access is scoped. The public marketing/booking site
(`/`, `/rooms`, `/book`, `/restaurant`, `/menu` — `src/features/public/`) is also
outside `RoleLayout` and unauthenticated, backed by rate-limited anon RPCs
(`get_public_hotel_info`, `get_public_menu`, `create_room_booking`, etc.).

## 6. Realtime

Dashboards that need live updates (kitchen order queue, table status, notifications,
the billing "awaiting invoice" count) subscribe via `useRealtimeTable`
(`src/hooks/useRealtimeTable.ts`), which wraps Supabase Realtime's Postgres Changes
feature. **This needs one manual step per Supabase project that the migrations don't
cover**: in the dashboard, go to **Database → Replication** and enable Realtime for
at least `orders`, `invoices`, `notifications`, `restaurant_tables`, and
`order_items`. Without it, those dashboards only update on a manual refresh. The
Tables page's pending self-order badge and the customer's status page instead poll on
an interval (TanStack Query `refetchInterval`) rather than subscribing to Realtime —
simple enough not to need it at this scale.

## 7. Deploying a separate instance for a new client

To stand up a fully independent instance of this app (its own repo, its own Supabase
project, its own Vercel project — not another restaurant/hotel inside this same
project):

1. **Repo**: copy the source into a fresh directory, `git init`, add the new GitHub
   remote, push. Nothing in the source hardcodes this repo's name or URL.
2. **Supabase project**: create it, then from the new repo:
   ```bash
   npx supabase login
   npx supabase link --project-ref <new-project-ref>   # updates supabase/config.toml
   npx supabase db push --remote
   ```
   This applies all migrations — schema, RLS, RPCs, and the `menu-images` /
   `restaurant-logos` / `room-images` storage buckets (created by migrations `0010`,
   `0024`, `0031` respectively, not a separate dashboard step) — and schedules the
   held-order-expiry `pg_cron` job (migration `0030`). Confirm it actually registered
   (availability depends on the project's extensions allowlist):
   ```bash
   npx supabase db query --remote=<new-project-ref> --read-only "select jobname, active from cron.job;"
   ```
   Then do the §6 Realtime-replication step and deploy `create-staff` (§4) against
   this new project. `supabase/seed.sql` seeds a generic demo restaurant/menu — skip
   it for a real client, or adapt it first.
3. **Auth → URL Configuration**: set the Site URL and add a Redirect URL for the new
   Vercel domain, so password-reset/confirmation email links point at the right app.
4. **Vercel project**: import the new repo (Vite is auto-detected; `vercel.json` only
   carries rewrites/security headers, nothing client-specific). Set
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (§1) in the new project's
   environment variables, then deploy. Never put the service-role key here — the
   frontend never needs it.
5. **Per-client content**: `public/robots.txt`/`public/sitemap.xml` ship with a
   placeholder domain — replace with the client's real one. `index.html`'s `<title>`
   and `public/favicon.svg` are generic — update if you want distinct branding.
   Restaurant name/address/phone/email/logo/hours and room/menu photos are all
   editable after first login (Admin → Settings, Hotel Rooms, Menu) — no code change
   needed.
6. `.github/workflows/ci.yml` needs no secrets (it never talks to a real Supabase
   instance), so it runs unmodified in the new repo.
7. Follow §3/§4 above to bootstrap the first Admin and the rest of the staff logins
   on the new project.
