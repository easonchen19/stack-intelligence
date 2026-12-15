# Architecture

Status legend: **[built]** exists and is tested · **[planned]** designed, not yet implemented.

## System overview

```
                 ┌──────────────────────────────────────────────┐
  Browser ──────▶│ apps/web — Next.js (App Router, RSC)         │ [built]
                 │  Public pages · Explore · Builder · Research │
                 │  Route handlers: /api/recommendations, ...   │ [built]
                 └───────────────┬──────────────────────────────┘
                                 │ server-side queries only
                 ┌───────────────▼──────────────────────────────┐
                 │ PostgreSQL (Supabase in production)          │ [built]
                 │ servers · tools · capabilities · provenance  │
                 │ stacks · signups · traces · outcomes         │
                 └───────▲───────────────────────▲──────────────┘
                         │                       │
     ┌───────────────────┴───────┐   ┌───────────┴──────────────────┐
     │ Ingestion jobs (TS)       │   │ services/lab — Optivio Lab (Py) │ [planned]
     │ Official MCP Registry,    │   │ agent runner · evaluation ·   │
     │ approved tools/list       │   │ JSONL events · aggregates     │
     └───────────────────────────┘   └───────────┬──────────────────┘
                                                 │ uses the same execution core
  External agent ──MCP (Streamable HTTP)──▶ ┌────▼─────────────────────────┐
  (Claude Code, Cursor, OpenAI-based, …)    │ services/gateway — Python    │ [planned]
                                            │ MCP server + MCP client      │
                                            │ authn · allowlists · routing │
                                            │ BYOK secrets · metering      │
                                            └────┬─────────────────────────┘
                                                 ▼
                                       Upstream MCP servers (approved endpoints only)
```

## Repository layout

| Path | Language | Purpose | Status |
| --- | --- | --- | --- |
| `apps/web` | TypeScript | Next.js public site and authenticated app | built (design system + shell) |
| `packages/contracts` | TypeScript | zod data contracts; exports JSON Schema to `json-schema/` | built |
| `services/gateway` | Python | FastAPI + official MCP Python SDK gateway | planned (Step 10) |
| `services/lab` | Python | Optivio Lab experiment runner and evaluator | planned (Step 8) |
| `data/` | — | Versioned source snapshots (real) and fixtures (synthetic), kept separate | planned (Step 4) |

## Decisions

### ADR-001: pnpm monorepo with a TypeScript frontend and Python services

The public product and app are Next.js + TypeScript. The gateway and Optivio Lab
are Python, because the official MCP Python SDK, FastAPI, and the
research/evaluation ecosystem fit them best, and existing FastAPI gateway code
can be reused. There is no Kubernetes, no graph database, and no microservice
sprawl at this stage.

### ADR-002: zod is the single source of truth for data contracts

`packages/contracts` defines every cross-boundary entity with zod: runtime
validation plus inferred TypeScript types. The build exports JSON Schema
(draft 2020-12) for the Python services. Cross-field rules (refinements) are
not expressible in JSON Schema. Python re-implements them and tests them.
`pnpm --filter @stack-intel/contracts schemas:check` fails CI if the exported
schemas drift.

### ADR-003: Feature availability registry gates the UI

`apps/web/src/lib/features.ts` declares every surface as `live`,
`private_beta`, or `planned`. Navigation and CTAs render only `live` features.
Unit tests assert that functional-MVP surfaces stay non-live until they are
verified. This enforces "never label a feature live unless it works end to
end" in code, not just in review.

### ADR-004: PostgreSQL is the system of record (introduced in Step 4)

The catalog, provenance, stacks, signups, inquiries, traces, and outcomes live
in PostgreSQL. pgvector is added when semantic retrieval is implemented.
Catalog queries run server-side with indexes (GIN full-text over title, name
and description; trigram on names). The browser never receives the whole
catalog: pages are 24 rows, and filters live in the URL.

- **Schema:** plain SQL migrations in `db/migrations/`, applied in order by a
  runner that records a checksum and refuses edited migrations.
- **Local:** `scripts/dev-db.sh start` runs Postgres 16 on 127.0.0.1:54329
  (`stack_intel` for real data, `stack_intel_test` for fixtures).
- **Production:** Supabase project `optivio` (US East) via the Vercel
  integration: `SUPABASE_POSTGRES_POSTGRES_URL` (transaction pooler) for pages,
  `SUPABASE_POSTGRES_POSTGRES_URL_NON_POOLING` (session) for migrations, the
  catalog load and the sync lock. The resolution order (override, Supabase,
  then `DATABASE_URL`/`POSTGRES_URL`) lives in `src/server/db/connection.ts`.
  TLS is verified against Supabase's root CA, bundled in the app
  (`supabase-ca.ts`), because Node doesn't trust it by default. Supabase's Data
  API (PostgREST) isn't used: after every migration run, row-level security is
  on for every table (no policies) and the `anon`/`authenticated` roles hold no
  grants, so the public keys reach nothing. The app connects as the owner role.
  Before 2026-12-15 production ran on Neon; the first Supabase build copied the
  visitor data across once (`scripts/catalog/copy-visitor-data.ts`, recorded in
  `data_migrations`). The app uses a small `pg` pool attached with
  `attachDatabasePool` on Vercel, and every page that reads the database calls
  `connection()` first, so nothing is queried at build time.

### ADR-005: The gateway is a separate, persistent backend (introduced in Step 10)

The gateway is both an MCP server (to customer agents) and an MCP client (to
upstream servers). It needs long-lived connections, Streamable HTTP, and secret
handling, so it runs on a persistent backend (Railway, Render, Fly.io, or
similar), not inside frontend rendering. Routing of namespaced tools is
deterministic: no LLM in the routing path. The MCP specification has evolved
(including HTTP routing and authorization changes in 2026). Compatibility with
each advertised client is verified, not assumed.

### ADR-006: Deterministic, evidence-grounded recommendations (built in Step 5) [built]

Recommendations come from a deterministic pipeline (`src/builder/`,
`src/server/builder/`):

1. **Decompose** the objective into taxonomy capabilities. Default: keyword
   rules (`rules-v1`), each capability citing the words that triggered it, plus
   agent-handled work (summarizing, writing) and implied write access. Optional
   LLM reader (`llm-v1`, Claude via the official SDK, structured output limited
   to the taxonomy) runs only with `SI_INTENT_LLM=anthropic` and an API key;
   every capability it returns must quote a phrase that occurs in the
   objective, and any refusal, invalid or ungrounded output falls back to the
   rules with a visible note. The page says which reader was used.
2. **Retrieve** up to 8 candidates per capability from the catalog (reviewed
   mappings, hosted endpoints, observed tools and verified publishers first),
   plus servers the user pinned.
3. **Filter**: inactive and local-only servers are excluded (local-only can be
   allowed by the user), always with the reason; a pinned server that is
   excluded is reported, never dropped silently.
4. **Compose** (`cover-v1`): greedy set cover, pinned servers first, removed
   servers skipped. Tools for unrequested capabilities start unselected (least
   privilege).
5. **Order** candidates by named evidence only: named in the objective,
   reviewed mapping, coverage gain, observed tools, verified publisher. Cost and
   speed priorities are accepted but can't reorder anything until measured, and
   the UI says so. Ties that only the name breaks are disclosed.
6. **Explain**: each covered capability carries an `EvidenceClaim` (level
   `candidate`, referencing the mapping); alternatives per capability and
   one-server-removed alternative stacks are shown; no numeric scores exist.

State lives in the URL (validated, bounded), so the builder is shareable and
every control is a link or GET form. Saving recomputes the manifest on the
server from that state: clients never submit manifests.

### ADR-007: Catalog ingestion and tool discovery (introduced in Step 4)

- **Registry sync** (`apps/web/scripts/catalog.ts sync`) reads the Official MCP
  Registry page by page (100 per page, 200 ms apart, retries with backoff on
  429/5xx, redirects refused), validates every entry with zod, strips control
  and bidi characters, keeps https URLs only, and upserts with a content hash.
  Full runs mark servers that disappeared as `deleted`; incremental runs use
  `updated_since`. Every run, including failures, is recorded in
  `ingestion_runs`.
- **Classification** maps servers and tools to 23 capabilities by keyword, and
  stores the matched terms as evidence. Curated mappings override keywords.
- **Tool discovery** calls `tools/list` only on endpoints in
  `APPROVED_ENDPOINTS` (exact origin and path), with no credentials, through a
  guarded fetch: DNS resolution with private/reserved-range blocking, no
  redirects, 4 MB response cap, 20 s timeout, GET answered locally with 405.
  Tool names, schemas and descriptions are validated and size-capped, and are
  treated as untrusted text. Failures are recorded; nothing is substituted.
- **Never executed:** local packages (npm, PyPI, OCI, …). Their tools are
  reported as "not observed".
- **Production loading (build-time).** The production connection string exists
  only inside Vercel (a sensitive variable set by the database integration), so the
  production build loads the catalog itself: `apps/web/vercel.json` runs
  `catalog deploy-sync` before `next build`. It runs only when
  `VERCEL_ENV=production` and `SI_CATALOG_ON_BUILD=1`, uses the direct
  (unpooled) connection, and holds a Postgres advisory lock so two builds never
  write at once. Order: migrations (failure fails the build), then a full sync
  if no complete full sync exists (failure fails the build, so a partial
  catalog never ships as complete) or an incremental sync otherwise (failure is
  logged and the previous catalog stays), then tool discovery. Every production
  deploy therefore refreshes the catalog; preview, CI and local builds never
  write.
- **Scheduled refresh (Step 7).** A daily Vercel cron calls
  `/api/cron/maintenance` (bearer `CRON_SECRET`), which runs an incremental
  sync under the same advisory lock (skipped while a build holds it, or before
  the first full sync) and prunes data past its retention. The sync code lives
  in `src/server/catalog/sync.ts` and is shared by the CLI, the build and the
  cron. Tool discovery stays build-only.

## Frontend structure (`apps/web/src`)

```
app/                    Routes. Root layout = skip link + SiteHeader + <main id="main"> + SiteFooter
  page.tsx              Homepage (static)
  opengraph-image.tsx   Social image, rendered on request with Geist fonts and registry figures
  explore/ tools/ capabilities/   Catalog explorer (Step 4)
  builder/ stacks/      Stack Builder and saved stacks (Step 5)
  research/ methodology/ benchmarks/   Research center, report pages + per-report OG image (Step 6)
  publishers/ early-access/ docs/ privacy/   Publisher program, signup, API docs, privacy notice (Step 6)
  api/                  recommendations, capabilities, stacks, events (funnel beacons),
                        health (database + last sync), cron/maintenance (daily, CRON_SECRET)
  robots.ts sitemap.ts  Indexing gate (SI_ALLOW_INDEXING=1) and indexable pages only
  dev/components/       Internal component preview (gated, noindex, fictional fixtures only)
components/
  ui/                   Primitives (Button, Badge, Card, form controls, Tabs, Dialog/Drawer, Tooltip, Table)
  layout/ brand/        Shell: header, mobile nav, theme toggle, footer, page header, breadcrumbs, logo
  catalog/ evidence/    Domain: provider identity, tool/stack cards, evidence and data-class badges
  data/ states/ code/   Metrics (Metric contract), empty/error/unavailable/loading states, code + copy
  charts/               ChartFrame + Recharts islands + zero-JS HTML charts
content/                Typed page content + registry snapshot (JSON validated at import)
  research/             Publications + their datasets (generated JSON, zod-validated, served as downloads)
server/                 Server-only: db client, catalog queries, builder engine, growth (forms + events), rate limits
  components/home/      Homepage sections (intent form, figures, flow diagram, pilot study, ...)
lib/                    features (availability registry), theme, internal-routes gate, site URL, format, cn
../scripts/             apps/web/scripts: registry snapshot, catalog CLI, research-registry (report dataset from the local catalog)
proxy.ts                Gates /dev/* (404 unless development, Vercel preview, or SI_INTERNAL_ROUTES=1)
styles/tokens.test.ts   WCAG contrast guard over globals.css tokens
```

Conventions:

- **Server Components by default.** Client islands: theme toggle, nav links
  (active state), mobile nav, Radix overlays, copy button, Recharts charts.
- **Never import runtime code from `@stack-intel/contracts` into client
  components** (it would ship zod to the browser). Use `import type` there and
  validate on the server.
- **Filters and sorting are URL state** (links), so they work without
  JavaScript and are shareable.
- **Recharts renders after mount** (`DeferUntilMounted`). It calls
  `Math.random()` during render, which Next 16 rejects in prerendering. Every
  chart's data table is server-rendered.
- **Container queries** (`@container`) for components that live in
  variable-width contexts (header, chart frames).
- Runtime-read assets live in `apps/web/assets/` and are listed in
  `outputFileTracingIncludes` (OG image fonts). A standalone e2e run
  (`NEXT_STANDALONE=1`) verifies the deployed bundle contains everything.
- `tslib` is a direct dependency of `apps/web`. pnpm had marked it "skipped"
  (it first appears as a dependency of an optional wasm package), which broke
  Radix Dialog's `use-sidecar` import. The direct dependency keeps it installed.

## Next.js specifics (v16.5)

- `cacheComponents: true` and `partialPrefetching: true` are enabled. Cache data
  with `"use cache"` plus `cacheLife(...)`. Wrap uncached or request-time reads
  in `<Suspense>`. `GET` route handlers follow the same prerendering model as
  pages.
- Route types are generated (`next typegen`). `LayoutProps<"/">` and
  `PageProps<"/route">` are global helpers.
- Tailwind v4 runs through the `@tailwindcss/turbopack` loader configured in
  `next.config.ts`.
- Fonts come from the `geist` package (self-hosted). Builds make no font network
  calls.
- Always consult `apps/web/node_modules/next/dist/docs/` for current APIs.

## Security baseline

- Secrets live server-side only, encrypted at rest, and are referenced by
  opaque ids (`cred_…`). They are never in manifests, URLs, logs, analytics, or
  browser storage. Contracts reject secret-like values.
- Outbound requests go only to allowlisted endpoints, with SSRF protection
  (scheme, host, resolved-IP checks, redirect limits).
- No public unauthenticated execution proxy. No arbitrary stdio package
  execution.
- A customer's gateway token is never forwarded upstream. Audience, scope, and
  workspace ownership are verified on every request.
- Upstream tool descriptions and outputs are untrusted content.
- Public forms (Step 6) are server actions: contract validation, a honeypot,
  per-client rate limits in Postgres, and messages that never echo input into
  logs. Submitted URLs are stored and never fetched.
- Funnel analytics are first-party only (`/api/events`): same-origin, no
  cookies, DNT/GPC honoured, a daily-rotating salted id, paths without query
  strings.
- HTTP security headers on every route (`src/lib/security-headers.ts`, wired in
  `next.config.ts`): CSP with `default-src 'self'` and no framing, nosniff,
  strict referrer policy, COOP, permissions policy. `script-src` allows
  `'unsafe-inline'` because the prerendered shell streams inline scripts.
- Fail closed: a deployment without `SI_HASH_SALT` refuses writes; the cron
  endpoint refuses requests when `CRON_SECRET` is unset or short. No CORS
  headers are sent.
