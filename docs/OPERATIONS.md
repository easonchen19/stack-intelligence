# Operations

How to run, deploy, check, roll back and launch Stack Intelligence (Release 01,
the public research site). Nothing here creates paid resources.

## Environments

| Environment | Where | Database | Notes |
| --- | --- | --- | --- |
| Local | `pnpm dev` / `pnpm build && pnpm start` | Local Postgres from `scripts/dev-db.sh start` (`stack_intel` real catalog, `stack_intel_test` fixture) | Copy `apps/web/.env.example` to `apps/web/.env.local` |
| CI | GitHub Actions (`.github/workflows/ci.yml`) | Postgres service container, fixture data only | Format, lint, typecheck, unit, build, browser tests, standalone browser tests |
| Preview | Vercel deployments of branches other than `main` | **The production Neon database** (see warning) | Behind Vercel login |
| Production | Vercel, every push to `main` | Neon `neon-camel-saddle` | Behind Vercel login until launch |

> **Warning: previews share the production database.** The Neon integration
> gives preview deployments the same `DATABASE_URL` as production. Preview
> *builds* never write (the catalog load runs only for production), but a
> form submitted on a preview deployment is stored in production. Today only
> `main` is deployed. Before working on branches, either turn on Neon branching
> for previews in the integration settings, or remove the database variables
> from the Preview environment.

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
  Neon database (below).

## Database

- **Migrations:** plain SQL in `db/migrations`, applied in order with checksums
  by `pnpm --filter web catalog migrate` (production: by the build).
- **Backups and restore:** Neon keeps a restore window (point-in-time
  restore). Its length depends on the Neon plan; check it in the Neon console
  (project settings). To restore, create a branch from a point in time in the
  Neon console and point `DATABASE_URL` at it, or restore the main branch.
  Practise this once before relying on it.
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
- No third-party error-monitoring service is set up. Adding one (for example
  Sentry) is an owner decision; see the setup checklist.

## Personal data requests

Signups and publisher inquiries are in the Neon database (tables `signups` and
`publisher_inquiries`). Use the Neon SQL editor:

```sql
-- What we hold for an address
select * from signups where email = lower('person@example.org');
select * from publisher_inquiries where email = lower('person@example.org');
-- Delete it
delete from signups where email = lower('person@example.org');
delete from publisher_inquiries where email = lower('person@example.org');
```

Usage events hold no email or address (a daily-rotating hash only), so they
can't be matched to a person.

## Going live (owner actions)

The site is built and verified, but it stays private until these are done, in
this order:

1. **Contact address and operator.** Set `NEXT_PUBLIC_CONTACT_EMAIL`
   (Production) to a monitored mailbox. The privacy notice and publisher pages
   show it. The privacy notice does not yet say who operates the site (a person
   or a company); privacy law in many places expects that, so the owner decides
   what to state. Never invent entity details.
2. **Domain (optional but recommended).** Vercel → Project → **Settings** →
   **Domains** → add the domain and create the DNS records Vercel shows. Vercel
   issues the HTTPS certificate. Then set `NEXT_PUBLIC_SITE_URL` to
   `https://<domain>` (Production) so canonical URLs, the sitemap and share
   links use it.
3. **Remove `SI_INTERNAL_ROUTES`** from Production and Preview, so `/dev/*`
   returns 404.
4. **Allow indexing:** set `SI_ALLOW_INDEXING=1` (Production only).
5. **Make it public:** Vercel → **Settings** → **Deployment Protection**. Either
   keep protection on `*.vercel.app` and serve the public site on the custom
   domain (the current setting already exempts custom domains), or turn
   protection off. Prefer the domain: with protection off, every preview
   deployment is public too, and previews write to the production database.
6. **Redeploy** production (robots, sitemap and headers are read at build
   time).
7. **Smoke test from a logged-out browser:** the five pages in *Checking a
   deploy*, plus one early-access signup and one publisher inquiry (then delete
   them with the SQL above), `robots.txt` and `sitemap.xml`.

## Setup checklist: services you own

| Service | Needed for | Status |
| --- | --- | --- |
| Contact mailbox | Launch (privacy notice) | Not provided |
| Domain | Launch (recommended) | Not registered |
| Email sending (e.g. Resend, Postmark) | Signup confirmations, research updates | Not chosen; forms confirm on screen only |
| Error monitoring (e.g. Sentry) | Alerts on runtime errors | Not set up; use Vercel logs |
| LLM API key | Optional AI reading of objectives in the builder | Not provided; rules-only mode is used and labelled |
| Vendor and model API keys, experiment budget | Stack Lab (Step 8) | Not provided |
| Gateway hosting | Gateway (Step 10) | Not provisioned |
| Vercel plan | Launch | Hobby. Vercel limits Hobby to non-commercial personal use; a company site belongs on Pro |
| Neon plan | Launch traffic | Free: 1 GB storage, 100 compute-hours a month. Steady traffic can use the hours up, and the database then pauses until the month resets (catalog, builder and forms stop). Watch usage in Neon |
| Runtime log retention | Debugging after launch | Hobby keeps runtime logs for about an hour; error monitoring or Pro closes the gap |
