# Testing Guide

Two suites exist today:

- **Unit** (`tests/unit`, Vitest): pure logic and small components — currency
  formatting, date-range helpers, error-message mapping, client error logging, the
  app-wide `ErrorBoundary`, the waiter order-cart hook (`useOrderCart`), the shared
  `HourlyChargeControl` (`tests/unit/HourlyChargeControl.test.tsx` — the per-hour
  table charge picker: no-presets state, applying a rate, and its error paths), and
  the `src/services/*` layer (`tests/unit/services/`, including `menu.test.ts` for
  the menu service's `getMenuItemAndVariantNames` lookup, and hourly-charge coverage
  in `billing.test.ts`/`orders.test.ts`). Run with `npm run test:unit`.
- **E2E** (`tests/e2e`, Playwright): a live-backend suite that runs against a real
  Supabase project rather than a disposable local stack (see
  [tests/e2e/README.md](./tests/e2e/README.md) for exactly what it covers, how it
  stays safe to re-run, and how to point it at your own project). Run with
  `npm run test:e2e`.

Not yet built: an integration tier (RBAC/route-guard tests, realtime update tests)
sitting between the two — currently those paths are only exercised by the E2E suite.

## CI

`.github/workflows/ci.yml` runs lint, typecheck (`tsc -b`), `npm run test:unit`, and
`npm run build` on every push/PR to `main`. Only the unit suite runs in CI — the E2E
suite needs real OWNER credentials and mutates a real restaurant's tables/orders, so
it's deliberately kept out of CI and run manually (see
[tests/e2e/README.md](./tests/e2e/README.md)).

## Scenarios the E2E suite covers

The full workflows described in the original spec ([docs/InitialPrompt.txt](./docs/InitialPrompt.txt), section 21):
waiter places an order, chef updates item status, admin closes a table and generates
an invoice. Also in scope: a FRONTDESK login exercising the same table/order/discount
actions as WAITER but rejected for table setup and discount-code creation; seating a
`RESERVED` table; and the QR self-ordering flow end-to-end (anon submission → staff
approval/rejection → the customer's status page updating) — see
[RLS_POLICIES.md](./RLS_POLICIES.md#anonymous-access-qr-self-ordering) for the
anonymous-access model that flow depends on.
