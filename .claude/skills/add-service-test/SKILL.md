---
name: add-service-test
description: Write or update Vitest unit tests for a src/services/*.ts file using this repo's Supabase query-builder mock. Use when a service file is new, changed, or lacks test coverage.
argument-hint: [service-file]
context: fork
agent: service-test-writer
---

Write or update unit tests for `$ARGUMENTS` (a file under `src/services/`, e.g.
`orders` or `src/services/orders.ts`). Follow the pattern and conventions you
already know for this repo's test infrastructure. Report back which test file you
wrote/updated and whether `npx vitest run` is green for it.
