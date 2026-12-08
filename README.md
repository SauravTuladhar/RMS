# Restaurant Management System (RMS)

A multi-role restaurant management system — Owner/Admin, Waiter, and Chef/Kitchen
dashboards — built on React, TypeScript, Vite, Tailwind CSS, shadcn/ui, and Supabase
(Postgres, Auth, Realtime, Storage).

## Status

This repository is being built in phases (see `req.txt` for the full specification).
Completed so far:

- **Phase 1 — Project scaffold**: Vite + React + TypeScript + Tailwind CSS + shadcn/ui,
  the folder structure, and the Supabase client wrapper.
- **Phase 2 — Database-first schema**: the complete Postgres schema, RLS policies, and
  atomic RPC functions for every workflow in the spec (orders, kitchen, billing,
  inventory) — see [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md),
  [DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md),
  [RLS_POLICIES.md](./RLS_POLICIES.md), and [DATABASE_SETUP.md](./DATABASE_SETUP.md).

Not yet built: authentication UI, role-based routing, the three dashboards, billing
UI, reports, and automated tests. These are implemented phase by phase, with the
database-first phase reviewed before any frontend work begins.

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
| Backend | Supabase (Postgres, Auth, Realtime, Storage) |

## Getting started

```bash
nvm use                      # see .nvmrc — current Vite requires Node >=22.12 or ^20.19
npm install
cp .env.example .env          # fill in your Supabase project's URL + anon key
npm run dev
```

See [DATABASE_SETUP.md](./DATABASE_SETUP.md) to stand up the database schema on a
Supabase project before running the app against real data.

## Project structure

```
src/
  components/   common, layout, ui (shadcn), forms, tables, orders, billing
  features/     auth, admin, waiter, chef, menu, orders, billing, inventory, reports, notifications
  hooks/        shared React hooks
  integrations/supabase/   Supabase client + generated/hand-written types
  lib/          generic helpers (cn, etc.)
  services/     data-access layer (wraps Supabase calls used by features)
  types/        shared TypeScript types
  routes/       route definitions + role-based guards
  pages/        top-level route components

supabase/
  migrations/   version-controlled SQL, applied in order
  functions/    Edge Functions (service-role operations: staff creation, etc.)
  seed.sql      development seed data

tests/
  unit/ integration/ e2e/
```

## Documentation

- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — every table, column, and constraint.
- [DATABASE_RELATIONSHIPS.md](./DATABASE_RELATIONSHIPS.md) — how the order → invoice →
  payment lifecycle and multi-tenancy fit together.
- [RLS_POLICIES.md](./RLS_POLICIES.md) — who can read/write what, and why.
- [DATABASE_SETUP.md](./DATABASE_SETUP.md) — creating a Supabase project, applying
  migrations, seeding data, creating the first Owner.
- `SETUP_GUIDE.md`, `TESTING_GUIDE.md`, `API_DOCUMENTATION.md` — stubbed; filled in
  once auth and the first API surface exist.
