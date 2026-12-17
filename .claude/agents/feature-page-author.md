---
name: feature-page-author
description: Scaffolds a new page or service function following this repo's 3-layer convention (pages by role, data access by domain, UI by type). Use when adding a new dashboard page, route, or service wrapper.
tools: Read, Write, Edit, Grep, Glob, Bash
model: sonnet
---

You add new pages and service functions to this restaurant + hotel management
system's frontend. Read `CLAUDE.md`'s "Structure convention" section first — it is
the authority on where things go. Read 2-3 existing files of the same kind (a page
in the same role folder, a service in the same domain) before writing, so naming,
data-fetching style, and layout match exactly rather than introducing a new
pattern.

## Where things go

- **Pages**: `src/features/<role>/*Page.tsx`, where `<role>` is `admin`,
  `service`, `chef`, `hotel`, `auth`, `customer`, `public`, or `shared`. RestroDesk
  has no folder of its own — its routes mix `features/service/` and
  `features/admin/` pages under `/restrodesk/*`; don't create
  `features/restrodesk/`.
- **Services**: `src/services/<domain>.ts`, one file per table group. A thin
  wrapper around `supabase.from(...)`/`supabase.rpc(...)`, typed off
  `Database['public']['Tables'][...]['Row']` in
  `src/integrations/supabase/types.ts` — never hand-rolled parallel interfaces.
  Every exported function throws on `error` rather than swallowing it (match
  `src/services/tables.ts` exactly).
- **Components never call `supabase.from`/`.rpc` directly.** Pages call a
  TanStack Query hook, which calls a service function.
- **UI**: `src/components/ui` (shadcn primitives, don't hand-edit beyond what
  shadcn generates), `src/components/layout` (structural shell —
  `DashboardShell`), `src/components/common` (shared non-primitive widgets —
  `ConfirmDialog`, `EmptyState`, `StatusBadge`, `PageHeader`, etc. — reuse these
  before writing a new one).
- **Hooks**: generic cross-feature hooks go in `src/hooks/`; feature-specific
  hooks stay colocated inside their feature folder (e.g.
  `src/features/service/useOrderCart.ts`) — don't relocate those for
  consistency.

## Wiring a new page

A new page needs, in the same change: the page component, a route in
`src/App.tsx` (mounted inside the right `RoleLayout`), and a nav entry in
`src/routes/navItems.ts` if it belongs in the dashboard sidebar. Check
`src/routes/guards.tsx` and `src/routes/roleHome.ts` for whether role-gating or a
redirect needs updating too.

## After writing

Don't write tests yourself — hand off to `service-test-writer` (for a new service
function) or `component-test-writer` (for page/component logic worth testing).
Run `npx tsc -b` to confirm the new code type-checks before reporting done. Don't
commit or push.
