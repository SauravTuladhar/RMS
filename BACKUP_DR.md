# Backup & Disaster Recovery

This project has one Supabase project (`thcfhrbpktotgpnyibxa`, "RMS") and no staging
environment — production is the only database, with real payments flowing through it.
There is currently no automated check or CI step that verifies backups are enabled;
this document exists so that gap is at least visible and actionable.

## Current status: **unverified**

Nobody running this assistant has the ability to check or change a billing-tier setting
in the Supabase dashboard. Whether point-in-time recovery (PITR) is enabled on this
project has not been confirmed as of this writing — **confirm it yourself** before
treating this section as a safety net:

1. Open the [Supabase dashboard](https://supabase.com/dashboard/project/thcfhrbpktotgpnyibxa)
   → **Settings → Database → Backups**.
2. Check whether PITR is enabled, and what the retention window is. PITR is a paid-plan
   feature (not available on the Free tier) — if the project is on Free, only the
   daily/weekly snapshot backups included at that tier apply, which have a much coarser
   recovery granularity (you can restore to a snapshot time, not to an arbitrary point).
3. Note the current retention window somewhere durable (this file, or wherever the
   restaurant's operational runbook lives) so a future incident doesn't start with
   "how far back can we even go."

## How to restore

1. In the dashboard's **Backups** tab, pick either a PITR timestamp or a daily snapshot.
2. Supabase restores into a **new** project, not in place — plan for a URL/API key
   change (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in `.env`, and the Vercel
   project's environment variables) once the restored project is ready.
3. Re-run `supabase link --project-ref <new-ref>` locally before pushing any further
   migrations against it.
4. Spot-check a few recent `orders`/`payments` rows against whatever paper/POS trail
   exists for that period — a restore rolls back every table to the same instant, so a
   payment recorded after the restore point will be gone from the DB even though the
   money changed hands in reality.

## Belt-and-suspenders: manual snapshots

Dashboard backups are the primary safety net, but a periodic manual export costs little
and protects against the dashboard/billing-tier gap above being wrong when it's needed
most:

```bash
# Requires the Supabase CLI logged in (or SUPABASE_ACCESS_TOKEN set) and linked to this project.
supabase db dump --remote -f backup-$(date +%Y%m%d).sql
```

Store the resulting file somewhere outside this machine (cloud storage, encrypted if it
leaves your control) — a dump sitting next to the only other copy of the data defeats
the point. There's no automation for this yet; treat it as a periodic manual task until
someone wires up a scheduled job for it.

## What's already durable without a restore

- `audit_logs` — append-only record of every RPC-driven mutation (who did what, when).
- `client_error_logs` (added `0017`) — client/app-level failures, not database state,
  but useful context if an incident started with a string of failed requests.

Neither of these substitutes for an actual backup — they help explain *what happened*,
not recover lost rows.
