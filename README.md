# Restaurant Management System (RMS)

A multi-role restaurant management system — Owner/Admin, Waiter, and Chef/Kitchen
dashboards — built on React, TypeScript, Vite, Tailwind CSS, shadcn/ui, and Supabase
(Postgres, Auth, Realtime, Storage).

## Status

This repository is being built in phases (see `InitialPrompt.txt` for the full
specification). Completed so far:

- **Phase 1 — Project scaffold**: Vite + React + TypeScript + Tailwind CSS + shadcn/ui,
  the folder structure, and the Supabase client wrapper.
- **Phase 2 — Database-first schema**: the complete Postgres schema, RLS policies, and
  atomic RPC functions for every workflow in the spec (orders, kitchen, billing,
  inventory) — see [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md),
  [DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md),
  [RLS_POLICIES.md](./RLS_POLICIES.md), and [DATABASE_SETUP.md](./DATABASE_SETUP.md).
- **Phase 3 — Frontend**: authentication (login/signup/forgot/reset/complete-setup),
  role-based routing and guards, and the three dashboards —
  - **Admin/Owner**: dashboard, orders, billing, tables, menu, categories, staff,
    reports, inventory, expenses, settings.
  - **Waiter**: dashboard, tables, menu browsing + cart, order placement,
    notifications.
  - **Chef/Kitchen**: dashboard, live order queue, completed orders, notifications.

  Each dashboard is backed by a `services/` data-access layer that wraps the
  Supabase RPCs and tables, with realtime updates via `useRealtimeTable`.

Not yet built: automated tests (`tests/unit`, `tests/integration`, `tests/e2e` exist
but are empty) and a production deployment pipeline.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, TypeScript (strict), Vite |
| Styling | Tailwind CSS v4, shadcn/ui, Lucide icons |
| Forms | React Hook Form + Zod |
| Data fetching | TanStack Query |
| Routing | React Router |
| Charts | Recharts |
| Notifications | Sonner |
| Exports | xlsx (Excel), CSV |
| Backend | Supabase (Postgres, Auth, Realtime, Storage, Edge Functions) |

## Getting started

```bash
nvm use                      # see .nvmrc — current Vite requires Node >=22.12 or ^20.19
npm install
cp .env.example .env          # fill in your Supabase project's URL + anon key
npm run dev
```

See [DATABASE_SETUP.md](./DATABASE_SETUP.md) to stand up the database schema on a
Supabase project before running the app against real data, and
[SETUP_GUIDE.md](./SETUP_GUIDE.md) for the full local setup including auth and the
three role-based dashboards.

Other scripts: `npm run build` (typecheck + production build), `npm run lint`
(oxlint), `npm run preview` (serve the production build locally).

## Project structure

```
src/
  components/
    common/     shared widgets (ConfirmDialog, EmptyState, StatusBadge, NotificationsList, DateRangeFilter)
    layout/     DashboardShell (role-aware shell used by every dashboard)
    ui/         shadcn/ui primitives
  features/
    auth/       login, signup, forgot/reset password, complete-setup, AuthProvider/useAuth
    admin/      Owner/Admin dashboard pages (orders, billing, tables, menu, staff, reports, inventory, expenses, settings)
    waiter/     Waiter dashboard pages, menu browser, order cart
    chef/       Chef/Kitchen dashboard pages (live queue, completed orders)
  hooks/        useRestaurantId, useRealtimeTable, useDateRangeFilter
  integrations/supabase/   Supabase client + generated/hand-written types
  lib/          generic helpers (cn, currency, dateRanges, csv, excel, queryClient)
  services/     data-access layer wrapping Supabase tables/RPCs (orders, billing, menu, tables, inventory, expenses, staff, reports, notifications, settings, audit)
  routes/       route definitions, role-based guards, nav items, role-home redirects
  pages/        top-level route components (NotFoundPage)

supabase/
  migrations/   version-controlled SQL, applied in order (0001–0010)
  functions/    Edge Functions (service-role operations, e.g. create-staff)
  seed.sql      development seed data

tests/
  unit/ integration/ e2e/   (scaffolded, not yet populated)
```

## Documentation

- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — every table, column, and constraint.
- [DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md) — how the order → invoice →
  payment lifecycle and multi-tenancy fit together.
- [RLS_POLICIES.md](./RLS_POLICIES.md) — who can read/write what, and why.
- [DATABASE_SETUP.md](./DATABASE_SETUP.md) — creating a Supabase project, applying
  migrations, seeding data, creating the first Owner.
- [SETUP_GUIDE.md](./SETUP_GUIDE.md) — full local setup: environment variables, auth,
  and running the Admin/Waiter/Chef dashboards.
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — the Supabase RPC surface and the
  `services/` layer that wraps it.
- [TESTING_GUIDE.md](./TESTING_GUIDE.md) — test layout and what's covered so far.
