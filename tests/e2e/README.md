# E2E tests

Live, real-backend end-to-end test for the RMS app. There's no local Supabase
stack available in this environment (no Docker), so this suite runs directly
against the real "Momo Palace" production project instead of a disposable
copy. It's written to be safe to re-run:

- It only ever picks up a table that is currently `AVAILABLE` with zero guests
  (looked up at runtime -- never hardcoded), so it won't touch an occupied,
  reserved, or otherwise busy table.
- It creates exactly one throwaway `FRONTDESK` staff login
  (`e2e-frontdesk-<timestamp>@example.test`) and deactivates it at the end.
- The one order it creates is force-closed as `WRITTEN_OFF` (not `COMPLETED`,
  so it never shows up in revenue reports) before the table is cleared back
  to `AVAILABLE`.
- Cleanup runs in a `finally` block, so it still runs if an assertion fails
  partway through.

If the suite is interrupted (e.g. the process is killed) before cleanup runs,
check for and manually fix:
- A `profiles` row with `email` like `e2e-frontdesk-*@example.test` -- set
  `is_active = false` or delete it.
- The test table stuck as `OCCUPIED` with a `WRITTEN_OFF` order -- clear it
  from the UI.

## What it covers

Three bugs fixed in this session, end to end against the real app and database:

1. A table's QR code used to encode `.../order/<id>/undefined` when
   `qr_token` was missing or null. The test opens the QR dialog and asserts
   the encoded URL never contains `undefined` and matches a real token.
2. FRONTDESK staff couldn't create orders or clear tables, because
   production was silently missing most of the FRONTDESK-role migration's
   effect. The test creates a FRONTDESK login, has it review and approve a
   customer order request, and clear the table afterward.
3. Staff creation was broken (stale Edge Function / masked error messages).
   The test creates a brand-new FRONTDESK login through the real "Add staff"
   UI flow and confirms the profile exists with the right role.

It also exercises the customer-facing self-ordering flow end to end: an
anonymous browser context scans the (now-valid) QR link, browses the menu,
and submits an order -- then FRONTDESK reviews and approves it.

## Running it

1. Start the dev server in one terminal: `npm run dev` (defaults to
   `http://localhost:5173`).
2. Set credentials for an OWNER or ADMIN account on the restaurant you want
   to test against. Either export them or put them in `.env.e2e` at the repo
   root (gitignored):

   ```
   E2E_OWNER_EMAIL=owner@example.com
   E2E_OWNER_PASSWORD=...
   ```

   `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are read from the repo's
   existing `.env`, so you don't need to duplicate those.

3. Run: `npm run test:e2e`

If no `AVAILABLE` table with zero guests exists right now, or no OWNER
credentials are configured, the test skips itself with a clear reason rather
than failing or touching a table it shouldn't.
