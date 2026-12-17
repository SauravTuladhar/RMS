---
name: pre-deploy-check
description: Pre-deploy checklist for this repo — run verification, then walk through the migration/Edge Function/push sequence with explicit confirmation at each production-affecting step.
disable-model-invocation: true
---

Run this checklist in the main conversation — do not fork it away, since several
steps affect production and need the user's explicit confirmation before you
proceed.

1. **Verify.** Launch the `verify-runner` agent (lint, typecheck, tests, build).
   Do not continue past this step unless it reports a full pass. If it fails, stop
   and report what failed instead of proceeding.
2. **Migrations.** If there are new/changed files under `supabase/migrations/` not
   yet applied to the linked project, confirm with the user, then run
   `supabase db push --remote`.
3. **Edge Functions.** If any Edge Function under `supabase/functions/` is new or
   changed, confirm with the user, then run `supabase functions deploy <name>` for
   each one.
4. **Commit + push.** Confirm with the user, then commit and `git push origin
   main`. This triggers Vercel's build (gated by its `ignoreCommand` config).

Treat each of steps 2-4 as a separate, explicit, confirmed action — never batch
them into one unattended sequence. Report what you did after each step before
moving to the next.
