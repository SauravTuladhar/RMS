# CLAUDE.md

Guidance for Claude Code (and anyone else) working in this repo. This is a combined
restaurant + hotel management system — see [README.md](./README.md) for the product
overview and [DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) /
[API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md) / [RLS_POLICIES.md](./docs/RLS_POLICIES.md)
for the backend. This file documents the frontend's structure convention, which has
never been written down before — it exists only by habit, so read this before adding
a new page, service, or component so it lands in the right place.

## Structure convention

The `src/` tree follows a deliberate 3-layer split: pages by role, data access by
domain, UI by type.

- **Pages by role** — `src/features/<role>/*Page.tsx`. Each role that has its own
  dashboard gets a folder: `admin/`, `service/`, `chef/`, `hotel/`. Shared,
  unauthenticated surfaces get their own folders too: `auth/` (login/signup/etc.),
  `customer/` (the QR self-order page), `public/` (the public hotel booking site —
  home, rooms, booking form, restaurant info), and `shared/` (small route components
  not tied to any one role, e.g. `NotFoundPage`).
  - **`RESTRODESK` has no feature folder of its own, by design.** Its routes
    (`/restrodesk/*` in `src/App.tsx`) mount a mix of `features/service/` pages
    (`ServiceDashboardPage`, `ServiceTablesPage`, `ServiceMenuPage`) and
    `features/admin/` pages (`AdminOrdersPage`, `AdminBillingPage`,
    `AdminInventoryPage`, `AdminExpensesPage`) under its own URL namespace and its
    own `RoleLayout`/nav. Don't go looking for a `features/restrodesk/` folder —
    there isn't one, and there's no need to create one just to add a RestroDesk
    feature; wire the route in `src/App.tsx` + `src/routes/navItems.tsx` to an
    existing Service/Admin page the same way the current routes do, unless the
    behavior genuinely needs to diverge.
  - The old `/waiter/*` and `/frontdesk/*` URLs (pre-`0023` role names) are kept as
    `<Navigate replace>` redirects to `/service/*`/`/restrodesk/*` in `src/App.tsx` —
    don't remove them without checking nothing still links to the old paths.
- **Data access by domain** — `src/services/*.ts`, one file per table group (e.g.
  `orders.ts`, `billing.ts`, `hotel.ts`, `publicBooking.ts`). Each service is a thin
  wrapper around `supabase.from(...)`/`supabase.rpc(...)` and defines its own types
  off the generated `Database` type in `src/integrations/supabase/types.ts`
  (`type Room = Database['public']['Tables']['rooms']['Row']`, etc.) rather than
  hand-rolling parallel interfaces. Components never call `supabase.from`/`.rpc`
  directly — always go through a service function, called from a TanStack Query
  hook. See [API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md) for the full
  service-to-RPC map.
- **UI by type** — `src/components/{ui,layout,common}`. `ui/` is shadcn/ui
  primitives (don't hand-edit these beyond what shadcn generates). `layout/` is
  structural shell components (`DashboardShell`, the role-aware shell every
  dashboard mounts inside). `common/` is shared, non-primitive widgets used across
  multiple features (`ConfirmDialog`, `EmptyState`, `StatusBadge`,
  `NotificationsList`, `StatCard`, `DateRangeFilter`, `PageHeader`, `ErrorBoundary`).
- **Hooks split** — generic, cross-feature hooks live in `src/hooks/`
  (`useRestaurantId`, `useRealtimeTable`, `useDateRangeFilter`, `usePageMeta`,
  `useNotificationSound`, `useMutedSound`, `usePendingInvoiceCount`).
  Feature-specific hooks are colocated inside their feature folder instead (e.g.
  `src/features/auth/useAuth.ts`, `src/features/service/useOrderCart.ts`) — don't
  move those into `src/hooks/` just for consistency; they're intentionally scoped to
  the feature that owns them.

## Known follow-ups — not done in this pass

These are known gaps, intentionally left alone during the docs/structure cleanup
that introduced this file. Don't fix them opportunistically as a side effect of an
unrelated change; call them out if you're asked to do a larger refactor.

- **Large, multi-concern page files.** Several pages mix data-fetching, multiple
  dialogs, and page-level layout in one file well past a few hundred lines — e.g.
  `src/features/service/ServiceTablesPage.tsx` (839 lines) and
  `src/features/admin/InventoryPage.tsx`. Splitting these into smaller
  components/hooks is a real improvement but a bigger refactor with no functional
  benefit on its own — out of scope here.
- **Thin service-layer test coverage.** `tests/unit` covers some of `src/services/`
  but not uniformly; most of the hotel/booking services (`hotel.ts`,
  `publicBooking.ts`) and several restaurant services have little or no unit test
  coverage today.
- **Regenerating `src/integrations/supabase/types.ts`.** It's currently
  hand-maintained to track the migrations (see
  [DATABASE_SETUP.md](./docs/DATABASE_SETUP.md#6-regenerate-typescript-types-from-the-live-schema-optional-but-recommended)),
  and is already slightly stale — it lists the retired `OWNER` role
  (`export type AppRole = 'OWNER' | 'ADMIN' | 'SERVICE' | 'CHEF' | 'RESTRODESK' |
  'HOTELDESK'`) with no annotation that it's dead, unlike the hand-written docs in
  this repo which all flag it as retired/merged into `ADMIN` (migration `0025`).
  Regenerate it against a live, linked Supabase project with:
  ```bash
  supabase gen types typescript --project-id <your-project-ref> > src/integrations/supabase/types.ts
  ```
  then diff the result against the current file before committing. Not done as
  part of this pass because this session has no Supabase CLI credentials — it
  needs a human (or an agent) with access to the linked project to run it.

## Working efficiently in this repo

Project-scoped agents (`.claude/agents/`) and skills (`.claude/skills/`) encode
this repo's recurring, pattern-shaped workflows so you don't redo them from
scratch inline, and so each runs on the cheapest model that can reliably do the
job. Reach for these instead of hand-rolling the same work again:

- **`/add-page <role> <what it does>`** (→ `feature-page-author` agent) — scaffold
  a new dashboard page (and service function, if needed) in the right feature
  folder, wired into `src/App.tsx` routes and `src/routes/navItems.ts`.
- **`/add-service-test <service-file>`** (→ `service-test-writer` agent) — write or
  update Vitest tests for a `src/services/*.ts` file against this repo's Supabase
  query-builder mock helper. Use whenever a service file is new, changed, or
  untested.
- **`/add-component-test <file>`** (→ `component-test-writer` agent) — write Vitest
  + React Testing Library tests for anything in `src/components/`, `src/hooks/`,
  or `src/lib/` — i.e. anything that isn't a service wrapper.
- **`/add-e2e-test <flow>`** (→ `e2e-test-writer` agent) — write a Playwright spec
  under `tests/e2e/` for a flow that spans multiple roles/pages and needs
  live-backend coverage. Runs against real production data, so it follows strict
  cleanup/safety conventions — see `tests/e2e/README.md`.
- **`/add-migration <what it needs to do>`** (→ `migration-author` agent) — author
  a new `supabase/migrations/NNNN_*.sql` file following the house security rules
  (`is_active_staff` checks, idempotency keys for financial/order RPCs) and update
  all four `docs/` files in the same change.
- **`/add-edge-function <what it needs to do>`** (→ `edge-function-author` agent)
  — author a new `supabase/functions/<name>/index.ts` for an operation that needs
  the service-role key (admin user creation, password resets) and can't run from
  the browser client. Prefer a `SECURITY DEFINER` RPC (`/add-migration`) unless
  the task genuinely needs the admin API.
- **`rls-security-reviewer` agent** — read-only; run it after any change to
  `supabase/migrations/` or RLS policies, before committing, to catch
  client-trusted roles/`restaurant_id`, unchecked `SECURITY DEFINER` functions, or
  cross-restaurant data leakage.
- **`convention-reviewer` agent** — read-only; run it after adding/changing a
  page, component, hook, or service, before committing, to catch drift from this
  file's own structure convention (components bypassing the service layer,
  hand-rolled types, a new page missing route/nav wiring, a stray
  `features/restrodesk/`).
- **`verify-runner` agent** — runs `npm run lint`, `npx tsc -b`, `npx vitest run`,
  and `npm run build` and reports pass/fail concisely. Use before any commit.
- **`/fix-verify`** (→ `verify-fixer` agent) — runs the same loop and
  automatically fixes mechanical failures (unused imports, obvious type errors);
  never touches a failing test's assertions, always reports those for you to
  decide.
- **`/sync-docs <what changed>`** (→ `docs-sync` agent) — update
  `docs/USER_GUIDE.md`, `docs/SETUP_GUIDE.md`, and/or `docs/TESTING_GUIDE.md`
  after a feature/role/setup/test-suite change — these three have no other
  owner (the four schema docs are `migration-author`'s job).
- **`/pre-deploy-check`** — the full pre-deploy checklist: verification, then
  migrations/Edge Functions/push, each step explicitly confirmed. Doesn't
  auto-trigger (`disable-model-invocation`) — invoke it by name when you're
  actually about to deploy.
