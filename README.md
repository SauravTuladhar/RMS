# Restaurant Management System (RMS)

A multi-role restaurant **and hotel** management system — Admin, Service/RestroDesk,
Chef/Kitchen, and HotelDesk dashboards, plus QR-code customer self-ordering and a
public hotel booking site — built on React, TypeScript, Vite, Tailwind CSS,
shadcn/ui, and Supabase (Postgres, Auth, Realtime, Storage).

## Status

This repository is being built in phases (see [docs/InitialPrompt.txt](./docs/InitialPrompt.txt)
for the full specification). Completed so far:

- **Phase 1 — Project scaffold**: Vite + React + TypeScript + Tailwind CSS + shadcn/ui,
  the folder structure, and the Supabase client wrapper.
- **Phase 2 — Database-first schema**: the complete Postgres schema, RLS policies, and
  atomic RPC functions for every workflow in the spec (orders, kitchen, billing,
  inventory) — see [DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md),
  [DATABASE_RELATIONSHIPS.md](./docs/DATABASE_RELATIONSHIPS.md),
  [RLS_POLICIES.md](./docs/RLS_POLICIES.md), and [DATABASE_SETUP.md](./docs/DATABASE_SETUP.md).
- **Phase 3 — Frontend**: authentication (login/signup/forgot/reset/complete-setup),
  role-based routing and guards, and the dashboards —
  - **Admin**: dashboard, orders, billing, tables (incl. QR code
    view/print/regenerate per table), menu, categories, staff, reports, inventory,
    expenses, settings. (The separate `OWNER` role was operationally merged into
    `ADMIN` in migration `0025` — there's now a single restaurant-manager role.)
  - **Service** and **RestroDesk**: the same dashboard pages (RestroDesk is the same
    operational permission set as Service — seat/order/hold/merge/clear tables, apply
    discounts, mark items served — just without table setup or discount-code
    authoring) — dashboard, tables, menu browsing + cart, order placement,
    notifications, reviewing/approving customer self-order requests. (Renamed from
    `WAITER`/`FRONTDESK` in migration `0023`; the old `/waiter/*` and `/frontdesk/*`
    URLs still redirect to `/service/*`/`/restrodesk/*`.)
  - **Chef/Kitchen**: dashboard, live order queue, completed orders, notifications.

  Each dashboard is backed by a `services/` data-access layer that wraps the
  Supabase RPCs and tables, with realtime updates via `useRealtimeTable`.
- **Phase 4 — QR self-ordering**: each table gets a unique, scannable link a customer
  can use to browse the menu and submit an order from their own phone with no login.
  The request lands as a pending item a Service/RestroDesk staffer reviews and
  approves/rejects from the Tables page; an approved request becomes a normal order
  through the exact same kitchen pipeline as a staff-entered one, and the customer
  sees a live status page (Pending → Approved/Rejected). See
  [USER_GUIDE.md](./docs/USER_GUIDE.md) for the walkthrough.
- **Phase 5 — Hotel module**: a parallel room-booking business line alongside the
  restaurant — `src/features/hotel/` (dashboard, rooms, bookings) for the new
  **HotelDesk** role, backed by the `rooms`/`room_bookings`/`room_booking_payments`
  tables and their RPCs (`confirm_room_booking`, `cancel_room_booking`,
  `check_in_room_booking`, `check_out_room_booking`, `record_room_booking_payment` —
  see [API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md)), plus a public, unauthenticated
  booking site (`/`, `/rooms`, `/book`, `/restaurant`) where a guest checks room
  availability and books with no login, then looks up their booking status with
  their reference code + phone number. See migrations `0021`/`0022`.

- **Tests**: Vitest unit tests (`tests/unit`) and a live-backend Playwright E2E suite
  (`tests/e2e`) covering QR ordering, staff creation, and the FrontDesk role — see
  [TESTING_GUIDE.md](./docs/TESTING_GUIDE.md).
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) runs lint, typecheck, unit
  tests, and a production build on every push/PR to `main`. The live-backend E2E
  suite is intentionally excluded from CI (see [TESTING_GUIDE.md](./docs/TESTING_GUIDE.md))
  and stays a manual/local-only run. Production hosting is on Vercel.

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

See [DATABASE_SETUP.md](./docs/DATABASE_SETUP.md) to stand up the database schema on a
Supabase project before running the app against real data, and
[SETUP_GUIDE.md](./docs/SETUP_GUIDE.md) for the full local setup including auth and the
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
    admin/      Admin dashboard pages (orders, billing, tables + QR codes, menu, categories, staff, reports, inventory, expenses, settings, error log) — also mounts the hotel rooms/bookings pages under /admin/hotel/*
    service/    Service dashboard pages, menu browser, order cart (RestroDesk reuses these plus a couple of Admin pages under /restrodesk/* — it has no feature folder of its own, see CLAUDE.md)
    hotel/      HotelDesk dashboard pages (dashboard, rooms, bookings)
    chef/       Chef/Kitchen dashboard pages (live queue, completed orders)
    customer/   public, unauthenticated QR self-order page (CustomerOrderPage)
    public/     public, unauthenticated hotel booking site (home, rooms, booking form, restaurant info)
    shared/     small shared route components not tied to one role (NotFoundPage)
  hooks/        useRestaurantId, useRealtimeTable, useDateRangeFilter
  integrations/supabase/   Supabase client + generated/hand-written types
  lib/          generic helpers (cn, currency, dateRanges, csv, excel, queryClient)
  services/     data-access layer wrapping Supabase tables/RPCs (orders, billing, menu, tables, inventory, expenses, staff, reports, notifications, settings, audit, customerRequests, customerOrdering, hotel, publicBooking, errorLogs)
  routes/       route definitions, role-based guards, nav items, role-home redirects

supabase/
  migrations/   version-controlled SQL, applied in order (0001–0027)
  functions/    Edge Functions (service-role operations, e.g. create-staff)
  seed.sql      development seed data

tests/
  unit/   Vitest unit tests
  e2e/    Playwright E2E suite (live-backend, see tests/e2e/README.md)
```

## Documentation

- [USER_GUIDE.md](./docs/USER_GUIDE.md) — how to actually use the app, role by role
  (Admin, Service/RestroDesk, Chef, HotelDesk) plus the customer QR self-ordering
  flow and the public hotel booking site.
- [DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) — every table, column, and constraint.
- [DATABASE_RELATIONSHIPS.md](./docs/DATABASE_RELATIONSHIPS.md) — how the order → invoice →
  payment lifecycle and multi-tenancy fit together.
- [RLS_POLICIES.md](./docs/RLS_POLICIES.md) — who can read/write what, and why.
- [DATABASE_SETUP.md](./docs/DATABASE_SETUP.md) — creating a Supabase project, applying
  migrations, seeding data, creating the first Owner.
- [SETUP_GUIDE.md](./docs/SETUP_GUIDE.md) — full local setup: environment variables, auth,
  and running the Admin/Service/RestroDesk/Chef/HotelDesk dashboards.
- [API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md) — the Supabase RPC surface and the
  `services/` layer that wraps it.
- [TESTING_GUIDE.md](./docs/TESTING_GUIDE.md) — test layout and what's covered so far.
- [BACKUP_DR.md](./docs/BACKUP_DR.md) — backup/disaster-recovery posture for the production
  database.
