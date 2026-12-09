# Setup Guide

Full local setup for running the app with authentication and all role-based
dashboards (Owner/Admin, Waiter, FrontDesk, Chef) plus the public QR self-ordering
page. For the database schema itself, see [DATABASE_SETUP.md](./DATABASE_SETUP.md)
first — the steps below assume that's done. For how to actually *use* the running
app once it's up, see [USER_GUIDE.md](./USER_GUIDE.md).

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

## 3. First Owner account

Sign up at `/signup`, then complete `/complete-setup` to create the restaurant and
its Owner profile (this calls the `create_restaurant_and_owner` RPC — see
[API_DOCUMENTATION.md](./API_DOCUMENTATION.md)). The signed-in user is redirected to
`/admin/dashboard` once their profile exists.

## 4. Adding staff (Admin/Waiter/FrontDesk/Chef logins)

From `/admin/staff`, the Owner/Admin creates staff logins for any of `ADMIN`,
`WAITER`, `FRONTDESK`, or `CHEF`. This calls the `create-staff` Supabase Edge
Function (`supabase/functions/create-staff`), which needs the service-role key and
must be deployed separately:

```bash
supabase functions deploy create-staff
```

The function generates a temporary password for the new staff member; share it with
them out of band so they can log in and (eventually) change it.

## 5. Role-based routing

Each role lands on its own dashboard after login (`src/routes/roleHome.ts`):

| Role | Home route | Nav (`src/routes/navItems.ts`) |
|---|---|---|
| OWNER / ADMIN | `/admin/dashboard` | Dashboard, Orders, Billing, Tables, Menu, Categories, Staff, Reports, Inventory, Expenses, Settings |
| WAITER | `/waiter/dashboard` | Dashboard, Tables, Orders, Menu, Notifications |
| FRONTDESK | `/frontdesk/dashboard` | Dashboard, Tables, Orders, Menu, Notifications (mounts the exact same page components as WAITER, just under `/frontdesk/*`) |
| CHEF | `/chef/dashboard` | Dashboard, Orders, Completed, Notifications |

`RoleLayout` (`src/routes/RoleLayout.tsx`) enforces that a signed-in user can only
reach routes allowed for their role; `src/routes/guards.tsx` handles the
signed-out/no-profile-yet/root-redirect cases.

`/order/:tableId/:qrToken` (`src/features/customer/CustomerOrderPage.tsx`) is the one
route that's intentionally outside `RoleLayout` entirely — no login, no role check.
It's the QR self-ordering page a customer's phone lands on; see
[USER_GUIDE.md](./USER_GUIDE.md) for the walkthrough and
[RLS_POLICIES.md](./RLS_POLICIES.md#anonymous-access-qr-self-ordering) for how its
anonymous access is scoped.

## 6. Realtime

Dashboards that need live updates (kitchen order queue, table status, notifications)
subscribe via `useRealtimeTable` (`src/hooks/useRealtimeTable.ts`), which wraps
Supabase Realtime's Postgres Changes feature. No extra setup is needed beyond having
Realtime enabled on the relevant tables (already done by the migrations in
`supabase/migrations`). The Tables page's pending self-order badge and the customer's
status page instead poll on an interval (TanStack Query `refetchInterval`) rather than
subscribing to Realtime — simple enough not to need it at this scale.
