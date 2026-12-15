# Operations

How to run, deploy, check, roll back and launch Optivio (Release 01,
the public research site). Nothing here creates paid resources.

## Environments

| Environment | Where | Database | Notes |
| --- | --- | --- | --- |
| Local | `pnpm dev` / `pnpm build && pnpm start` | Local Postgres from `scripts/dev-db.sh start` (`stack_intel` real catalog, `stack_intel_test` fixture) | Copy `apps/web/.env.example` to `apps/web/.env.local` |
| CI | GitHub Actions (`.github/workflows/ci.yml`) | Postgres service container, fixture data only | Format, lint, typecheck, unit, build, browser tests, standalone browser tests |
| Preview | Vercel deployments of every branch other than `main` (and of pull requests) | **The production database**, read-only for visitor content (see below) | Behind Vercel login; `noindex`; no Vercel Analytics |
| Production | Vercel, every push to `main` | Supabase `optivio` (US East, `iad1`) since 2026-12-15. Neon `neon-camel-saddle` (the launch database) is kept, unused, as a fallback | Public at `optivio.dev` since 2026-12-14 |

> **Previews share the production database.** The Supabase integration gives
> preview deployments the same connection as production. Preview *builds*
> never write (the catalog load and migrations run only for production), and
> since 2026-12-15 preview *deployments* refuse to store visitor content:
> sign-ups, publisher inquiries, saved stacks and funnel events are turned
> away with a "preview deployments don't store submissions" message
> (`previewWritesBlocked`, `apps/web/src/server/preview-writes.ts`). Catalog
> reads, the builder and rate limiting still work, so previews are fully
> browsable.
>
> To test forms on previews, previews need their own *migrated* database
> first. Supabase preview branches don't provide one as things stand: a branch
> starts empty, and preview builds never apply migrations or load the catalog,
> so a branched preview would show no catalog. Branches are also billed per
> hour on Supabase. Until that is worth solving, test forms locally
> (`pnpm dev` against the local database). Only once previews have their own
> migrated database, set `SI_PREVIEW_DB_ISOLATED=1` on the Preview environment.

### Preview workflow

1. Push any branch other than `main` (`git push -u origin my-change`). Vercel
   builds a preview and posts its URL on the commit and on any pull request.
   Each preview has a unique URL plus a stable branch URL
   (`optiviodev-git-<branch>-eason-9892s-projects.vercel.app`; long branch
   names are shortened with a hash) that always shows the branch's latest
   commit. First preview built this way: branch
   `preview/analytics-and-preview-guard`, ready in 21 s (2026-12-15).
2. Check it as described in **Checking a deploy** below. Previews are behind
   Vercel login (Standard Protection), send `noindex`, open `/dev/components`,
   and load no Vercel Analytics or Speed Insights.
3. Merge into `main` (or push `main`) to deploy to production. The production
   build is a fresh build from `main`; nothing is copied from the preview.
4. Optional: a stable pre-production address such as `staging.optivio.dev`
   can be assigned to a `staging` branch in Vercel → **Domains**. Standard
   Protection keeps it behind Vercel login, because only production custom
   domains are public. Not set up yet.

Environment variables are documented, with defaults and how to generate
secrets, in [`apps/web/.env.example`](../apps/web/.env.example).

## Deploying

1. Push to `main`. Vercel builds `apps/web` with `apps/web/vercel.json`:
   - `catalog deploy-sync` (production only, `SI_CATALOG_ON_BUILD=1`), which
     applies migrations (failure fails the build), syncs the registry
     (incremental after the first full load) and refreshes tool discovery for
     approved endpoints;
   - then `next build`.
2. CI runs the same checks on GitHub in parallel. A red CI does not block the
   Vercel deploy, so check it in the repository's **Actions** tab.

### Checking a deploy

Status codes are not enough: streamed pages return 200 even when part of the
render fails.

1. The deployment shows **Ready** in Vercel.
2. `GET /api/health` returns `{"status":"ok","database":"ok", ...}` with the
   last catalog sync time.
3. Open the homepage, `/explore`, a server page, `/builder?example=deep-research`
   and the research report in a browser. No "Something went wrong" screen.
4. Vercel → Project → **Logs**: no new errors.

## Rolling back

- **Code:** Vercel → Project → **Deployments** → pick the last good
  production deployment → **Instant Rollback** (or **Promote**). This takes
  effect in seconds and doesn't rebuild.
- **Database:** migrations are forward-only and, so far, additive (new tables,
  columns, indexes), so an older deployment keeps working against a newer
  schema. Keep new migrations additive. Rolling back data means restoring the
  database (below).

## Database

- **Migrations:** plain SQL in `db/migrations`, applied in order with checksums
  by `pnpm --filter web catalog migrate` (production: by the build).
- **Which database:** production uses the Supabase project `optivio` through
  the Vercel integration (variables prefixed `SUPABASE_POSTGRES_`). The order
  in which the app picks a connection is in `apps/web/.env.example`.
- **Backups and restore:** Supabase Pro takes daily backups (kept 7 days on
  Pro; point-in-time recovery is a paid add-on). See Supabase dashboard →
  Database → Backups. Practise a restore once before relying on it.
- **Data API locked down:** Supabase also exposes the database through its
  Data API using the public `anon` key. We don't use it: every migration run
  turns on row-level security for every table (no policies) and revokes the
  `anon` and `authenticated` grants (`restrictDataApi`, `src/server/db/migrate.ts`).
  Keep it that way; if a table is ever created outside the migration runner,
  the next production build locks it down.
- **The switch from Neon (2026-12-15):** the first production build on Supabase
  applied all migrations, copied the visitor data (sign-ups, publisher
  inquiries, funnel events, saved stacks and their revisions) from Neon once,
  keeping ids, and recorded it in `data_migrations` so it never runs twice;
  then it loaded the catalog fresh from the registry. Anything submitted on the
  old deployment while that build ran (about 5 minutes) exists only in Neon.
- **Neon is kept as a fallback.** Deployments made before the switch still
  point at Neon (Vercel fixes environment variables per deployment), so
  Instant Rollback to one of them goes back to Neon, without anything written
  to Supabase since. When you're confident in Supabase: Vercel → Storage →
  the Neon database → disconnect it from `optivio.dev` (then `DATABASE_URL`
  and friends disappear; nothing reads them while Supabase is connected), and
  delete the Neon database later if you want.
- **Never point local commands at production.** The research dataset script
  refuses remote databases; the other scripts don't, so keep the production
  connection string out of local shells.

## Scheduled maintenance

`vercel.json` schedules `GET /api/cron/maintenance` daily at 07:23 UTC. Vercel
sends `Authorization: Bearer $CRON_SECRET`; anything else gets 401. The job:

- deletes usage events older than 395 days, rate-limit rows older than a day,
  and publisher inquiries older than 24 months (the privacy notice's
  retention);
- runs an incremental registry sync, under the same advisory lock as build-time
  syncs (skipped if a build holds it, or if no full sync has completed).

It logs one line of counts (`maintenance: {...}`) and returns 500 if the
catalog sync failed. Tool discovery (contacting MCP servers) is not part of the
job; it runs only in production builds. To run the job by hand, call the
endpoint with the secret (Vercel → Settings → Environment Variables →
`CRON_SECRET`):

```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" https://<production-host>/api/cron/maintenance
```

## Monitoring

- `GET /api/health`: database reachability and the last successful catalog
  sync. `status: degraded` means no database is configured; HTTP 503 means the
  database didn't answer.
- Vercel → **Logs** and **Observability** for runtime errors.
- Vercel → **Analytics** (page views) and **Speed Insights** (Core Web
  Vitals), production only. Each must be enabled once in its dashboard tab;
  until then the site loads the scripts but Vercel records nothing. The page
  address is redacted in the browser first (`analytics-redact.ts`: query
  strings other than `utm_*`, fragments and saved-stack IDs are removed,
  `/api` and `/dev` are never sent) and nothing is sent under Do Not Track or
  Global Privacy Control.
- **Mixpanel** (product analytics and Session Replay), production only and
  only for visitors who click "Allow" in the consent banner. Token:
  `NEXT_PUBLIC_MIXPANEL_TOKEN` on Vercel Production (build-time; redeploy
  after changing it). Check events in Mixpanel → **Events** (Live View) and
  replays in **Session Replay**. Tracking plan and privacy rules:
  `docs/DATA_CONTRACTS.md` → "Product analytics". Recommended: a separate
  Mixpanel project for development, so test traffic never mixes with
  production; set its token only in a local `.env.local`.
- No third-party error-monitoring service is set up. Adding one (for example
  Sentry) is an owner decision; see the setup checklist.

## Personal data requests

Signups and publisher inquiries are in the Supabase database (tables `signups`
and `publisher_inquiries`). Use the Supabase SQL editor:

```sql
-- What we hold for an address
select * from signups where email = lower('person@example.org');
select * from publisher_inquiries where email = lower('person@example.org');
-- Delete it
delete from signups where email = lower('person@example.org');
delete from publisher_inquiries where email = lower('person@example.org');
```

Usage events hold no email or address (a daily-rotating hash only), so they
can't be matched to a person. Mixpanel holds no email either (the domain only)
and has no identify call, so its data can't be found by email; a visitor can
delete what Mixpanel stored in their browser from `/privacy#product-analytics`.
Mixpanel's own deletion tools (by distinct id) apply if someone gives us theirs.

## Going live (done 2026-12-14)

The site is public at **https://optivio.dev**. What was set, for reference
and for any future environment:

| Setting | Value | Where |
|---|---|---|
| Domain | `optivio.dev`; `www.optivio.dev` redirects to it (308) | Vercel → Project → Domains (DNS on Vercel) |
| `NEXT_PUBLIC_CONTACT_EMAIL` | `eason@jaguarai.ai` (owner-approved) | Production + Preview |
| Operator line | "Optivio is operated by Jaguar AI" (`site.operator` in `src/lib/site.ts`) | privacy notice and footer |
| `NEXT_PUBLIC_SITE_URL` | `https://optivio.dev` | Production |
| `SI_ALLOW_INDEXING` | `1` | Production |
| `SI_INTERNAL_ROUTES` | `0` (no delete tool was available; the gate opens only on `1`) | Production + Preview |
| Deployment protection | unchanged: `*.vercel.app` needs a Vercel login, the custom domain is public | Vercel → Deployment Protection |

`NEXT_PUBLIC_*` values, robots and the sitemap are fixed at build time:
redeploy after changing them. Preview deployments still open `/dev/*`
(`VERCEL_ENV=preview`), behind Vercel login.

Still to do by hand: submit one early-access signup and one publisher inquiry
from a logged-out browser on optivio.dev, then delete them with the SQL above.

### Request bursts and the database

A new public domain gets scanned within minutes. On launch day a scanner sent
~200 requests to `/explore` in two minutes and ran the Neon Free compute out
of memory (see the release checklist log). Defences now in place:

- Parallel query is off for the app role (migration `0005`).
- Identical public catalog queries share one in-flight call and are reused for
  60 s per server instance (`CATALOG_QUERY_CACHE_MS`; `src/server/db/catalog-query.ts`).
  Catalog changes therefore show up within a minute of a sync.
- Each server instance opens at most 3 connections (`DATABASE_POOL_MAX`).

If bursts still cause errors: raise the Supabase compute size (Micro today),
or add a Vercel Firewall rate-limit rule for `/explore` (both can cost money;
owner decision).

## Setup checklist: services you own

| Service | Needed for | Status |
| --- | --- | --- |
| Contact mailbox | Launch (privacy notice) | ✅ `eason@jaguarai.ai` (owner-approved) |
| Vercel Web Analytics and Speed Insights | Page views and Core Web Vitals | Code shipped 2026-12-15; enable both in the Vercel dashboard (Analytics and Speed Insights tabs) |
| Mixpanel | Product analytics and Session Replay (opt-in) | ✅ Token set on Production (2026-12-15); confirm events in Live View. Recommended: a separate dev project |
| Separate preview database | Testing forms on previews | Not set up; previews refuse visitor writes (see Environments) |
| Domain | Launch | ✅ `optivio.dev`, registered at Vercel (DNS on Vercel); attached, `www` redirects to it |
| Email sending (e.g. Resend, Postmark) | Signup confirmations, research updates | Not chosen; forms confirm on screen only |
| Error monitoring (e.g. Sentry) | Alerts on runtime errors | Not set up; use Vercel logs |
| LLM API key | Optional AI reading of objectives in the builder | Not provided; rules-only mode is used and labelled |
| Vendor and model API keys, experiment budget | Optivio Lab (Step 8) | Not provided |
| Gateway hosting | Gateway (Step 10) | Not provisioned |
| Vercel plan | Launch | ✅ Pro (owner confirmed, 2026-12-14) |
| Database | Production | ✅ Supabase `optivio`, Pro plan, Micro compute (owner-created, 2026-12-15) |
| Neon (launch database) | Fallback only | Connected but unused since 2026-12-15; disconnect when confident (see Database) |
