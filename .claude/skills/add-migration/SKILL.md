---
name: add-migration
description: Author a new Supabase migration (schema, RPC, or RLS policy change) following this repo's security conventions, with the four docs/ files updated in the same change.
argument-hint: [what the migration needs to do]
context: fork
agent: migration-author
---

Author a new `supabase/migrations/NNNN_*.sql` file for: $ARGUMENTS

Follow the house conventions you already know (SECURITY DEFINER RPCs with their
own `is_active_staff` check, idempotency keys for financial/order RPCs, RLS scoped
by `restaurant_id`), and update `docs/DATABASE_SCHEMA.md`,
`docs/API_DOCUMENTATION.md`, `docs/RLS_POLICIES.md`, and
`docs/DATABASE_RELATIONSHIPS.md` in the same change. Report back the migration
filename, a summary of what it does, and which docs you updated.
