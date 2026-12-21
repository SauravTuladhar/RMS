# AWS Amplify Deployment Guide

This project's frontend currently deploys to [Vercel](../vercel.json) — that stays
the primary deploy path and this doc doesn't change it. This is an **additional,
alternative** guide for deploying the same frontend to
[AWS Amplify Hosting](https://aws.amazon.com/amplify/hosting/) instead (or as a
second environment), using AWS's free tier. Nothing here touches `vercel.json`; the
two configs are read by different platforms and coexist safely in the same repo.

> **Terminology note.** AWS has two products that both answer to "Amplify" today: the
> console-driven, Git-connected **Amplify Hosting** this doc covers (build settings
> in `amplify.yml`, redirects/custom headers configured in the console) — one of a
> handful of managed hosts, alongside Vercel, that build a Vite SPA from Git and
> serve it from a CDN — and a newer, CLI-first "AWS Amplify" experience that bundles
> hosting with a Postgres database and auth (`amplify.jsonc`, `npx ampx`). Don't let
> the AWS console nudge you toward the newer product by mistake; everything below
> assumes classic **Amplify Hosting**, since that's the one with a straightforward
> free-tier, Git-connected flow for a plain Vite SPA like this one.

## 1. What this covers (and what doesn't move)

Amplify Hosting only replaces **where the built static frontend is served from**.
Everything else stays exactly as it is today:

- **Supabase** (Postgres database, RLS policies, Edge Functions, migrations)
  continues to be deployed separately via the Supabase CLI
  (`supabase db push`, `supabase functions deploy create-staff`) exactly as
  described in [DATABASE_SETUP.md](./DATABASE_SETUP.md) and
  [SETUP_GUIDE.md](./SETUP_GUIDE.md). Amplify never talks to Supabase directly —
  the browser does, using the same two public env vars either host injects into
  the build.
- **Vercel** keeps deploying from the same repo/branch via `vercel.json`, untouched
  by anything in this doc.
- This repo's build itself is unchanged: `npm run build` (`tsc -b && vite build`),
  output in `dist/` — Amplify just needs to be told that, the same way Vercel's
  Vite auto-detection already knows it.

Use this guide if you want a second, independent hosting target on AWS's free tier
(e.g. to try Amplify, or to host a client's instance on AWS instead of Vercel per
[SETUP_GUIDE.md §7](./SETUP_GUIDE.md#7-deploying-a-separate-instance-for-a-new-client)) —
not as a replacement for the Vercel deploy.

## 2. Prerequisites

1. An AWS account (console access — [aws.amazon.com](https://aws.amazon.com)).
   New accounts get AWS's standard 12-month Free Tier window; see
   [§6](#6-free-tier-notes-and-caveats) for what that means for Amplify Hosting
   specifically.
2. This repo pushed to a Git provider Amplify can connect to (GitHub, GitLab,
   Bitbucket, or AWS CodeCommit) — same repo the Vercel deploy already uses is fine.
3. The two build-time env var values from [SETUP_GUIDE.md §1](./SETUP_GUIDE.md#1-environment-variables) —
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` — from your Supabase project's
   Settings → API page. Both are public/anon-safe (RLS enforces access control
   server-side), but Vite only inlines a `VITE_*` var into the client bundle if it's
   present **at build time**, so Amplify needs its own copy of these set as build
   environment variables — just like Vercel's project settings already have.

## 3. Console walkthrough

### 3.1 Connect the repo

1. In the AWS Console, go to **AWS Amplify → Hosting → Host a web app** (or
   **Create new app** → **Host web app**).
2. Choose your Git provider, authorize AWS Amplify's access, and select this
   repo.
3. Pick the branch to deploy (e.g. `main`). Amplify creates one app per repo and
   one environment per branch, so a `staging` branch can later become its own
   Amplify environment with its own env vars if you want that.

### 3.2 Build settings

Amplify auto-detects a Vite app from `package.json` and proposes build settings.
Confirm (or override) them to match this repo's actual build:

| Setting | Value |
|---|---|
| App build command | `npm run build` |
| Output directory (`baseDirectory`) | `dist` |

Rather than rely on autodetection, add the `amplify.yml` from [§4](#4-amplifyyml)
to the repo root — Amplify uses it automatically once present, and it's the same
idea as `vercel.json` carrying build config instead of leaving it to each
platform's UI.

### 3.3 Environment variables

In **App settings → Environment variables**, add:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project's Project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase project's anon/public key |

Same two values, same source, as [SETUP_GUIDE.md §1](./SETUP_GUIDE.md#1-environment-variables).
Never add the Supabase **service-role** key here — the frontend never needs it; it's
only used server-side by the `create-staff` Edge Function.

### 3.4 SPA rewrite rule (required)

This is a client-side-routed SPA (react-router), the same reason `vercel.json` has
a catch-all rewrite to `index.html`. Without an equivalent on Amplify, reloading any
non-root route (e.g. `/admin/dashboard`) 404s, because Amplify's CDN otherwise looks
for a literal file at that path.

In the Amplify console, go to **App settings → Rewrites and redirects** and add a
rule with these three fields (shown here on separate lines rather than in a table,
since the pattern itself contains `|` characters):

```
Source address:  </^[^.]+$|\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>
Target address:  /index.html
Type:            200 (Rewrite)
```

This is the pattern Amplify itself proposes when it detects a single-page app
(AWS's console offers it as a one-click default) — it rewrites any path without a
recognized static-asset extension to `index.html`, while leaving real asset
requests (`.js`, `.css`, images, fonts, etc.) alone. Don't substitute a bare
`/<*>` → `/index.html` catch-all: that also rewrites your JS/CSS/image requests to
`index.html`, which breaks the app instead of fixing it. Amplify's console UI and
exact rewrite syntax have changed before, so if the console's "single page app"
template differs from the pattern above when you set this up, prefer whatever the
console currently offers over copying this table verbatim — functionally it needs
to be: *any request that isn't a real static file falls through to
`/index.html` with a 200 status*, same as `vercel.json`'s
`"source": "/(.*)", "destination": "/index.html"`.

### 3.5 Deploy

Save and deploy. Amplify builds (`npm run build`) and serves `dist/` from its CDN
on an auto-generated `https://<branch>.<app-id>.amplifyapp.com` domain (a custom
domain can be attached later under **App settings → Domain management**). Every
push to the connected branch triggers a new build automatically, the same way
Vercel's Git integration does.

## 4. `amplify.yml`

Create this at the repo root (a sibling of `vercel.json` — the two files are read by
different platforms and don't conflict):

```yaml
version: 1
frontend:
  phases:
    preBuild:
      commands:
        - npm ci
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: dist
    files:
      - '**/*'
  cache:
    paths:
      - node_modules/**/*
```

This mirrors the `npm ci && npm run build` → `dist/` pipeline Vercel already runs;
`frontend.phases.preBuild`/`build` and `artifacts.baseDirectory` are Amplify's
equivalent of Vercel's auto-detected install/build/output steps.

## 5. Optional: custom headers for parity with `vercel.json`

`vercel.json` sets several security response headers (`X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`,
`Strict-Transport-Security`, and a `Content-Security-Policy-Report-Only` scoped to
`https://*.supabase.co`/`wss://*.supabase.co`). This isn't required to get Amplify
serving the app — it's **recommended, mirrors what the current Vercel deploy
already does**, and closes the gap rather than shipping a quietly weaker Amplify
deploy. Add a `customHeaders` block to `amplify.yml`:

```yaml
customHeaders:
  - pattern: '**/*'
    headers:
      - key: 'X-Content-Type-Options'
        value: 'nosniff'
      - key: 'X-Frame-Options'
        value: 'DENY'
      - key: 'Referrer-Policy'
        value: 'strict-origin-when-cross-origin'
      - key: 'Permissions-Policy'
        value: 'camera=(), microphone=(), geolocation=()'
      - key: 'Strict-Transport-Security'
        value: 'max-age=63072000; includeSubDomains; preload'
      - key: 'Content-Security-Policy-Report-Only'
        value: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';"
```

`customHeaders` can live at the top level of `amplify.yml` (applies to every
branch) or nested per-branch if you ever need different headers per environment —
see Amplify's "Customize headers" docs if you go that route.

## 6. Free-tier notes and caveats

As of this writing, AWS advertises Amplify Hosting's free tier (under the standard
**12-months-from-signup AWS Free Tier**, not an always-free allowance) as:

- Up to **1,000 build minutes/month**
- Up to **5 GB stored** on the CDN per month
- Up to **15 GB served** (data transfer out) per month

A small SPA like this one (a handful of MB of built assets, a handful of
builds/day at most) comfortably fits inside all three. That said, **AWS's free-tier
terms and figures change over time and this isn't a dated snapshot you should trust
indefinitely** — before relying on this for a real deployment, confirm current
numbers on AWS's own pages:
[aws.amazon.com/amplify/amplifyhosting](https://aws.amazon.com/amplify/amplifyhosting/)
and the general [AWS Free Tier](https://aws.amazon.com/free/) page. Two things worth
double-checking yourself:

- Whether the account you're using has already consumed part of its 12-month
  window on other services (the clock starts at account creation, not at first
  Amplify use).
- Custom domain + certificate (AWS Certificate Manager) costs, if you attach one —
  ACM certificates for Amplify-managed domains are free, but confirm nothing in
  your specific setup (e.g. Route 53 hosted zones) falls outside the free tier.

## 7. Troubleshooting

- **Blank/white page after a successful deploy, or a route 404s on refresh.**
  Almost always the missing SPA rewrite rule ([§3.4](#34-spa-rewrite-rule-required)).
  Confirm **App settings → Rewrites and redirects** has the rule and that it's
  active for the branch you deployed.
- **Page loads but auth/API calls fail, or the app won't get past a loading
  state.** Check **App settings → Environment variables** — `VITE_SUPABASE_URL`
  and `VITE_SUPABASE_ANON_KEY` must be set *and* the branch redeployed after adding
  them (Vite inlines them at build time; adding the vars alone doesn't retroactively
  patch an already-built bundle).
- **Build succeeds, but you get a white screen with nothing rendered.** Open the
  browser console. This repo's Supabase client
  (`src/integrations/supabase/client.ts`) throws explicitly if the env vars are
  missing or empty:
  ```
  Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env
  and fill in your Supabase project credentials.
  ```
  Seeing that error in the console on the deployed site means the same thing as
  above — the build ran without the env vars present, so double-check they're set
  for the correct branch/environment and redeploy.
- **Build fails on `tsc -b` or `npm run build`.** Nothing Amplify-specific here —
  reproduce locally with `npm ci && npm run build` first; if it fails the same way
  locally, it's not a hosting issue.

## 8. Research note: what if the database/backend also moved to AWS free tier?

> **This section is exploratory research, not a recommendation or a migration
> plan.** It exists to understand feasibility and rough cost if someone asked "could
> the whole backend live on AWS free tier too, not just the frontend host?" — it is
> not something this doc is proposing to do, and no part of it should be read as
> scheduled work. The app continues running on **Supabase + Vercel/Amplify** exactly
> as described in the rest of this doc; nothing here changes that.

Everything above this point only moves *where the static frontend is served from*.
This section asks a different, bigger question: what would it take to also move the
Supabase backend itself — Postgres, Auth, Realtime, Storage, `pg_cron`, Edge
Functions — onto AWS, and would it fit AWS's free tier? Each subsection below maps
one Supabase capability this repo actually depends on (per
[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md), [RLS_POLICIES.md](./RLS_POLICIES.md),
and this app's own source) to its closest AWS equivalent.

**A dated finding up front, confirmed this session via AWS's own pricing pages:**
sometime before this research, AWS restructured its free tier for *new* accounts
away from the classic "12 months of specific per-service allowances" model into a
credit-based **Free plan** — new sign-ups get $100 in credits immediately, can earn
up to $100 more, and that $200 is usable for up to 6 months (per
[aws.amazon.com/free](https://aws.amazon.com/free/)). Accounts created before that
change keep the older "up to 12 months free on select instances" wording, and a
separate "Always Free" category (30+ services, usage-capped, no time limit) sits
alongside both. This matters for the comparisons below: several of the specific
numbers that used to be quotable as "free for 12 months" are now better described as
"consumed out of a 6-month, $200 credit pool" for anyone signing up today — **confirm
which regime applies to the account you'd actually use before trusting any number in
this section**, the same hedge [§6](#6-free-tier-notes-and-caveats) already applies
to Amplify Hosting.

| Supabase feature | Closest AWS free-tier equivalent | Migration effort / gap |
|---|---|---|
| Postgres database + RLS | Amazon RDS for PostgreSQL (or Aurora Serverless, credit-funded) | Policy SQL ports almost as-is; replacing `auth.uid()` is the real work |
| Supabase Auth | Amazon Cognito | New JWT/claims shape cascades into every RLS policy and every `src/features/auth/` call site |
| Realtime (`postgres_changes`) | No drop-in equivalent — AppSync (GraphQL subs) or self-rolled WebSocket+Lambda | Hardest, least drop-in gap; core to chef/service live dashboards |
| Storage | Amazon S3 (+ CloudFront) | Fairly mechanical SDK swap in 3 files |
| `pg_cron` (hold-expiry jobs) | RDS for PostgreSQL supports `pg_cron` natively (verified) | Smaller gap than assumed — see 8.5 |
| Edge Functions (`create-staff`, `admin-change-password`) | AWS Lambda | Deno/Supabase handler → Node Lambda handler rewrite, not a config change |

### 8.1 Database + RLS → Amazon RDS for PostgreSQL

RLS itself is vanilla Postgres — `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` and
`CREATE POLICY` from `supabase/migrations/0008_rls_policies.sql` onward run
unmodified on any Postgres, including RDS. The schema, the `is_active_staff(p_restaurant_id
uuid, p_roles public.app_role[] default null)` helper function, and every table's
policies would copy over close to verbatim.

The dependency that doesn't port is `auth.uid()`. On Supabase, that's a SQL function
Supabase itself installs, which reads the current user's id out of the JWT claims
the PostgREST/Supabase connection pooler sets on the session. Plain RDS Postgres has
no such function and no such plumbing — there is no "Supabase Auth" layer sitting in
front of RDS setting those claims for you. Reproducing it means: standing up a
replacement auth layer (see [§8.2](#82-auth--amazon-cognito)) that issues JWTs, a
request layer that validates those JWTs and runs `SET LOCAL
request.jwt.claims = '...'` (or an equivalent custom GUC) per request/transaction,
and a hand-rolled `auth.uid()`-equivalent SQL function reading that GUC — which then
has to be substituted into `is_active_staff()` and, transitively, every policy that
calls it. **This is the single biggest hidden cost of a database move — not the data
migration itself**, which is comparatively mechanical (`pg_dump`/`pg_restore` or
Supabase's own migration export, point the app at a new connection string).

Free-tier figures, verified this session against
[aws.amazon.com/rds/free](https://aws.amazon.com/rds/free/):

- **New accounts (current credit-based Free plan):** `db.t3.micro`/`db.t4g.micro`
  PostgreSQL instances are eligible, funded from the $100–$200 credit pool described
  above, for up to 6 months — the page does not state a separate hard hours/storage
  cap on top of the credit pool for this new structure.
- **Legacy accounts (pre-restructuring):** the page describes "continu[ing] to use
  select RDS instances for free up to 12 months after your sign-up date" but defers
  the exact instance-hours/storage numbers to AWS's RDS FAQ and "Legacy Free Tier"
  pages, which this session did not fetch — **not confidently verified; don't quote
  a specific hours/GB figure for the legacy tier without checking those pages
  directly.**
- **Aurora PostgreSQL-compatible serverless**, if considered instead of RDS: the
  Free plan allows "up to 4 Aurora Capacity Units (ACU) and 1 GiB of storage per
  cluster" — also funded from the same credit pool, not a separate always-free
  allowance. 1 GiB is well below what this app's current Postgres data would likely
  need beyond initial testing.

### 8.2 Auth → Amazon Cognito

Verified via [aws.amazon.com/cognito/pricing](https://aws.amazon.com/cognito/pricing/):
Cognito's free tier is explicitly **not** tied to the 12-month AWS Free Tier window —
"the free tier does not automatically expire at the end of your 12-month AWS Free
Tier term, and it is available to both existing and new AWS customers indefinitely."
The actual allowance depends on the pricing tier/sign-in method:

- **Essentials and Lite tiers, direct or social sign-in:** 10,000 monthly active
  users (MAU) per account/organization, free, indefinitely.
- **SAML/OIDC federated sign-in:** a separate, much smaller 50 MAU/month allowance,
  regardless of pricing tier.
- **Plus tier:** no free tier at all.
- **Machine-to-machine token requests:** no free tier.

10,000 MAU is far more than this app's current per-restaurant staff headcount would
need, so cost isn't the blocker here — the blocker is that Cognito issues its own
JWT shape (`sub`, `cognito:username`, custom attributes you define), not Supabase
Auth's. Every place this repo currently reads `auth.uid()` in RLS policies, and
every `supabase-js` `auth.*` call in `src/features/auth/` (sign-in, session
refresh, password reset), would need to be re-pointed at Cognito's SDK and claims
shape — which is exactly the dependency flagged in [§8.1](#81-database--rls--amazon-rds-for-postgresql)
as the real cost of moving the database.

### 8.3 Realtime → no drop-in equivalent

This is the gap with no good AWS answer. Supabase Realtime's `postgres_changes`
model — subscribe to row-level inserts/updates/deletes on a table and get pushed
updates in the browser — doesn't have a one-to-one AWS product. This repo leans on
it non-trivially: `src/hooks/useRealtimeTable.ts` is a generic wrapper used by 7
other files (`NotificationsList.tsx`, `ChefDashboardPage.tsx`, `ChefOrdersPage.tsx`,
`ServiceDashboardPage.tsx`, `ServiceOrdersPage.tsx`, `useNotificationSound.ts`,
`usePendingInvoiceCount.ts`) — it's how the chef and service dashboards update live
without polling, not a peripheral feature.

The two realistic AWS options, neither drop-in:

- **AWS AppSync** (GraphQL subscriptions). Free tier verified via
  [aws.amazon.com/appsync/pricing](https://aws.amazon.com/appsync/pricing/): 250,000
  real-time updates/month + 600,000 connection-minutes/month, but — unlike
  Cognito — **this one is tied to the 12-month AWS Free Tier and "automatically
  expires after 12 months."** Functionally, AppSync means putting a GraphQL schema
  and resolvers in front of (or alongside) the existing Postgres tables — a
  different data-access model from `supabase.channel(...).on('postgres_changes',
  ...)`, not a config swap.
- **Self-rolled: API Gateway WebSocket + Lambda + a Postgres change feed.** E.g. a
  worker consuming RDS logical replication output and publishing to connected
  WebSocket clients via API Gateway's management API, or, as a cheaper-but-worse
  fallback, client-side polling (which defeats the point of the current live-update
  UX). This avoids AppSync's GraphQL remodel but means owning a persistent
  replication-consuming worker process, connection/reconnect handling for every one
  of the 7 consuming files, and no managed product doing the hard part for you.

Of everything in this section, this is the one where "move to AWS free tier" stops
being a hosting decision and starts being a real re-architecture of a core, live
feature.

### 8.4 Storage → Amazon S3 (+ CloudFront)

This is the most mechanical of the backend pieces to move. Three files use Supabase
Storage today: `src/features/admin/ItemFormDialog.tsx` (menu item images),
`src/features/admin/SettingsPage.tsx` (restaurant logo), and
`src/features/hotel/HotelRoomsPage.tsx` (room images). Swapping Supabase Storage's
upload/public-URL calls for the S3 SDK's equivalents, and Supabase Storage bucket
policies for S3 bucket policies + a CloudFront distribution in front for CDN
delivery, is a contained, file-scoped change — no RLS-style cascading dependency
like Auth/Realtime have.

Free-tier figures here are the one spot this session's verification came back
genuinely inconclusive, worth flagging plainly:

- [aws.amazon.com/s3/pricing](https://aws.amazon.com/s3/pricing/) did **not** state
  the classic standalone S3 free-tier numbers (storage GB / GET count / PUT count)
  this session — AWS's own pricing page no longer spells those out plainly the way
  it historically did. **Don't quote a specific S3-only GB/request figure from this
  doc; re-check AWS's current page yourself.**
- What *was* confirmed: a current, general "always free" allowance of the "first
  100GB per month" of data transferred out to the internet, aggregated across all
  AWS services/regions (not S3-specific).
- Also confirmed: CloudFront's current "$0/month Free plan" bundles 1M requests +
  100GB data transfer + 5GB of S3 storage together, per
  [aws.amazon.com/cloudfront/pricing](https://aws.amazon.com/cloudfront/pricing/) —
  this reads like AWS has restructured S3/CloudFront's free-tier marketing around
  this bundled plan rather than a separately-quoted S3 allowance, but this session
  could not confirm whether that fully supersedes the old S3-only free tier or
  whether both exist in parallel. Verify directly before sizing this.

### 8.5 `pg_cron` → RDS for PostgreSQL supports it natively (verified; narrower gap than assumed)

The hold-expiry scheduling in `supabase/migrations/0029_hold_expiry_infra.sql` and
`0030_schedule_hold_expiry_notifications.sql` uses `pg_cron`. It's reasonable to
assume RDS, as a managed Postgres, wouldn't ship an extension like that the way
Supabase's managed Postgres does — but checking AWS's own RDS PostgreSQL extensions
documentation this session shows that assumption is **wrong**: `pg_cron` (versions
1.4.1 through 1.6.7+, depending on minor version) is a supported extension across
RDS for PostgreSQL major versions 15 through 19, per
[AWS's PostgreSQL extensions release notes](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html).
It requires a custom DB parameter group (adding `pg_cron` to
`shared_preload_libraries`, which needs an instance reboot to take effect) rather
than the default parameter group, documented at AWS's dedicated
`PostgreSQL_pg_cron.html` page (this session confirmed the extension is listed and
versioned but did not read that full setup page end-to-end — the parameter-group
mechanics above are stated with reasonable confidence but worth a final check
against that page before relying on it).

Net effect: the hold-expiry jobs could plausibly stay as `pg_cron` jobs directly on
RDS for PostgreSQL, rather than needing a rewrite to EventBridge Scheduler + Lambda.
If a Lambda-based rewrite were preferred anyway (e.g. to keep scheduled logic out of
the database layer), **EventBridge Scheduler**'s free tier was verified at
14,000,000 invocations/month via
[aws.amazon.com/eventbridge/pricing](https://aws.amazon.com/eventbridge/pricing/) —
far more than this app's hold-expiry cadence would ever use — though this session
could not confirm whether that allowance is always-free or tied to the 12-month
window; the page's "unused free usage does not roll over" wording reads consistent
with either.

### 8.6 Edge Functions → AWS Lambda

`supabase/functions/create-staff/` and `supabase/functions/admin-change-password/`
both need the service-role key for admin-level operations the browser can't do
directly. Lambda is the natural AWS equivalent, but this is a **rewrite, not a
redeploy**: both functions are currently Deno-runtime handlers (`Deno.serve(...)`)
calling `supabase-js` with the service-role key; a Lambda port means a Node.js
handler (`exports.handler = async (event) => {...}`) behind API Gateway, with a
different request/response envelope, and the privileged credentials (service-role
Postgres access and/or Cognito admin API access, depending on how [§8.1](#81-database--rls--amazon-rds-for-postgresql)/[§8.2](#82-auth--amazon-cognito)
shake out) pulled from Secrets Manager or Lambda environment variables instead of
Supabase's injected service-role key.

Free-tier figure verified via
[aws.amazon.com/lambda/pricing](https://aws.amazon.com/lambda/pricing/): 1 million
requests + 400,000 GB-seconds of compute per month. These two functions are called
rarely (admin-initiated staff creation / password changes), so volume isn't a
concern. This session could **not** confirm from that page whether this allowance
is "Always Free" or scoped to the 12-month window — Lambda is commonly described
elsewhere as one of AWS's permanent always-free services, but that wasn't stated on
the page actually fetched this session, so treat it as unconfirmed rather than
asserted fact here.

### 8.7 Overall read

The frontend/hosting move this doc otherwise describes (Vercel → Amplify) is
genuinely trivial — it's a static SPA and a CDN, full stop. Moving the backend too
is not that. It isn't a toggle or a weekend's work; it's a multi-week
re-architecture with a few distinct categories of cost:

- **Mechanical and cheap:** Storage ([§8.4](#84-storage--amazon-s3--cloudfront)) and,
  per this session's finding, `pg_cron` ([§8.5](#85-pg_cron--rds-for-postgresql-supports-it-natively-verified-narrower-gap-than-assumed))
  turn out to be smaller gaps than the obvious assumption suggests.
- **Mechanical but not cheap in effort:** the database migration itself
  ([§8.1](#81-database--rls--amazon-rds-for-postgresql)) is a straightforward data
  move, but it drags in a genuinely hard dependency — replacing `auth.uid()` and
  everything that implies about re-plumbing RLS.
- **Hard no matter which way you cut it:** swapping Supabase Auth for Cognito
  ([§8.2](#82-auth--amazon-cognito)) is the same `auth.uid()` problem from the other
  side, and Edge Functions ([§8.6](#86-edge-functions--aws-lambda)) need an actual
  code rewrite, not a redeploy.
- **The real blocker:** Realtime ([§8.3](#83-realtime--no-drop-in-equivalent)) has no
  AWS product that matches what Supabase Realtime already does for this app's
  chef/service dashboards today. Either AppSync's GraphQL remodel or a self-rolled
  WebSocket/Lambda/logical-replication stack is a substantial build, not a
  migration step — and this is core, load-bearing UX for this app, not a nice-to-have.

Free-tier cost is very unlikely to be the deciding factor in whether this is worth
doing; Cognito's MAU allowance, Lambda's request/compute allowance, and
EventBridge's invocation allowance are all comfortably larger than this app's actual
usage. The deciding factor is engineering time to re-architect Auth and Realtime —
which is exactly why this doc treats this section as research, not a plan, and why
the rest of this doc leaves Supabase exactly where it is.
