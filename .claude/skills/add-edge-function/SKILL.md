---
name: add-edge-function
description: Author a new Supabase Edge Function for an operation that needs the service-role key (admin user creation, password resets, etc.) and can't run from the browser client.
argument-hint: [what the function needs to do]
context: fork
agent: edge-function-author
---

Author a new `supabase/functions/<name>/index.ts` for: $ARGUMENTS

Follow the house pattern you already know (CORS handling, caller authorization via
the `profiles` table before anything privileged, defensive body parsing, rollback
on partial failure, an `audit_logs` row). Report back the function name, what it
does, and which `src/services/*.ts` file should gain a wrapper for it.
