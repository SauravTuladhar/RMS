---
name: add-e2e-test
description: Write a Playwright end-to-end spec under tests/e2e that runs against the real Supabase backend. Use for a flow spanning multiple roles or pages that needs live-backend coverage.
argument-hint: [flow to cover]
context: fork
agent: e2e-test-writer
---

Write a new Playwright spec under `tests/e2e/` covering: $ARGUMENTS

Follow the existing safety conventions you already know (runtime-discovered safe
targets, throwaway accounts cleaned up in `finally`, non-destructive terminal
states). Update `tests/e2e/README.md`'s coverage section. Report back the spec
filename and a summary of what it covers — don't run it against production
without asking first.
