---
name: add-component-test
description: Write Vitest + React Testing Library tests for a component, hook, or utility function outside src/services/. Use for anything that isn't a Supabase service wrapper.
argument-hint: [component-hook-or-util-file]
context: fork
agent: component-test-writer
---

Write or update unit tests for `$ARGUMENTS` (a file under `src/components/`,
`src/hooks/`, a feature-colocated hook, or `src/lib/`). Follow the pattern you
already know for this repo's component/hook tests. Report back which test file
you wrote/updated and whether `npx vitest run` is green for it.
