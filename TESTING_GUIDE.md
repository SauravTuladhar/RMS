# Testing Guide

No automated tests exist yet. The `tests/{unit,integration,e2e}` directories are
scaffolded but empty — authentication, role-based routing, and all three dashboards
(Phase 3) were built without test coverage so far.

Planned, once a test runner is added:

- **Unit** (`tests/unit`): pure logic — price/discount/tax/payment calculations in
  `src/lib` and `src/services`, order-status transitions, inventory deduction.
- **Integration** (`tests/integration`): auth flows (login/signup/reset/
  complete-setup), RBAC (role-based route access), order creation end-to-end against
  a real Supabase project, realtime updates, payments and invoicing.
- **E2E** (`tests/e2e`, Playwright): the full workflows described in the spec
  (`InitialPrompt.txt`, section 21) — waiter places an order, chef updates item
  status, admin closes a table and generates an invoice.

No test runner (Vitest/Playwright) is installed yet; `package.json` has no `test`
script. This guide will be filled in once one is added.
