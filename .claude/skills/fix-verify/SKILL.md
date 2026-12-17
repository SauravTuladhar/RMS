---
name: fix-verify
description: Run lint/typecheck/test/build and automatically fix mechanical failures (unused imports, obvious type errors) — never touches a failing test's assertions.
context: fork
agent: verify-fixer
---

Run the full verification loop and fix whatever's safe to fix mechanically.
Report what you fixed and what you're leaving for me to decide (especially any
failing test — never adjust those yourself).
