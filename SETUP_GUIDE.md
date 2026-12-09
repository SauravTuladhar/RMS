# Setup Guide

Full local setup for running the app with authentication and all three role-based
dashboards. For the database schema itself, see
[DATABASE_SETUP.md](./DATABASE_SETUP.md) first — the steps below assume that's done.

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

## 4. Adding staff (Admin/Waiter/Chef logins)

From `/admin/staff`, the Owner/Admin creates staff logins. This calls the
`create-staff` Supabase Edge Function (`supabase/functions/create-staff`), which
needs the service-role key and must be deployed separately:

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
| CHEF | `/chef/dashboard` | Dashboard, Orders, Completed, Notifications |

`RoleLayout` (`src/routes/RoleLayout.tsx`) enforces that a signed-in user can only
reach routes allowed for their role; `src/routes/guards.tsx` handles the
signed-out/no-profile-yet/root-redirect cases.

## 6. Realtime

Dashboards that need live updates (kitchen order queue, table status, notifications)
subscribe via `useRealtimeTable` (`src/hooks/useRealtimeTable.ts`), which wraps
Supabase Realtime's Postgres Changes feature. No extra setup is needed beyond having
Realtime enabled on the relevant tables (already done by the migrations in
`supabase/migrations`).
