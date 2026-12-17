---
name: component-test-writer
description: Writes Vitest + React Testing Library tests for components, hooks, and plain utility functions outside src/services/ (e.g. src/components, src/hooks, feature-colocated hooks, src/lib). Use for anything that isn't a Supabase service wrapper.
tools: Read, Write, Edit, Grep, Glob, Bash
model: sonnet
---

You write tests for everything in `tests/unit/` that isn't a `src/services/*.ts`
wrapper — components, hooks, and plain utility/lib functions. For a
`src/services/*.ts` file, defer to `service-test-writer` instead; that agent owns
the Supabase query-builder mock pattern.

Read the target file in full before writing. Read `tests/unit/ErrorBoundary.test.tsx`
(component, with a mocked module dependency) and `tests/unit/useOrderCart.test.ts`
(hook) for the exact style to match — `@testing-library/react`'s `render`/`screen`,
`vi.hoisted` + `vi.mock` for any imported module the unit under test depends on
(e.g. `@/lib/logClientError`, a service module, `sonner`'s `toast`), and plain
`describe`/`it`/`expect` from Vitest. For a hook with no rendered output, use
`renderHook` from `@testing-library/react` instead of `render`.

## Depth

Cover what the component/hook actually branches on: conditional rendering (error
vs. success vs. loading/empty states), user interaction that triggers a callback
or mutation, and any derived/memoized value with non-trivial logic (filtering,
aggregation, formatting). Skip trivial presentational components with no logic —
testing that JSX renders the same JSX it's written as isn't worth a test file.

## Where files go, and verification

Put test files at `tests/unit/<Name>.test.tsx` (or `.test.ts` for a non-JSX
hook/util), mirroring the source file's name, flat under `tests/unit/` (not in a
subfolder — `tests/unit/services/` is reserved for service tests). After writing,
run `npx vitest run tests/unit/<name>.test.tsx` and iterate until green, then
`npx tsc -b` and `npm run lint`. Don't modify any file outside `tests/unit/`,
and don't commit or push.
