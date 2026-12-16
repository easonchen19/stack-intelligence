# Release Checklist and Implementation Status

Last updated: 2026-12-16 (research note: what it costs to show an AI agent its tools).

## Build plan

The playbook's 12 prompts, re-sequenced so the **Public Research launch
(Release 01)** can ship before work that depends on paid vendor credentials or
a live gateway.

| Step | Playbook prompt | Scope | Release | Status |
| --- | --- | --- | --- | --- |
| 1 | 00 | Foundation: monorepo, contracts, agent context, docs, test pipeline | 01 | ✅ Done |
| 2 | 01 | Design system, app shell, component preview route | 01 | ✅ Done |
| 3 | 02 | Production homepage | 01 | ✅ Done |
| 4 | 03 | Real catalog ingestion (Official MCP Registry) + MCP/tool explorer; Postgres | 01 | ✅ Done: live in production with the full registry |
| 5 | 06 | Stack Builder: deterministic, catalog-grounded recommendations | 01 | ✅ Done: live in production |
| 6 | 09 + 05 (public shell) | Research center, methodology, publishers, early access, analytics, SEO, benchmark pages in "research in progress" state | 01 | ✅ Done |
| 7 | 10 + 11 (public scope) | QA, security review, `PUBLIC_RESEARCH_READY` gate, deploy | 01 | ✅ Done: **public at https://optivio.dev since 2026-12-14** ([QA_REPORT.md](QA_REPORT.md)) |
| 8 | 04 | Optivio Lab v0.1 (Python): needs model and vendor API keys, budget approval | 02 | Planned |
| 9 | 05 | Benchmark platform on real Optivio Lab results | 02 | Planned |
| 10 | 07 | MCP gateway (Python) + integration flow, private beta | 03 | Planned |
| 11 | 08 | Workspace, execution analytics, outcome API | 03 | Planned |
| 12 | 10 + 11 (full) | Full QA, `LIVE_GATEWAY_READY` gate, production launch | 03 | Planned |

**Why this order:** the playbook's own launch strategy ships Research before
Benchmarks and the Gateway. The homepage's primary CTA ("Find my stack") needs
a working Stack Builder at launch, so the builder moves ahead of Optivio Lab.
Optivio Lab and the gateway depend on paid credentials and approvals, so they no
longer block the public launch.

## Implementation status

| Area | Status | Notes |
| --- | --- | --- |
| Monorepo (pnpm workspaces) | ✅ Built | `apps/web`, `packages/contracts` |
| Data contracts (zod + JSON Schema) | ✅ Built | 16 schemas exported; 15 rule tests |
| Feature availability registry | ✅ Built | Live: `home`, `explore`, `builder`, `benchmarks` (in-preparation page), `research`, `methodology`, `publishers`, `docs`, `early_access`, `privacy`. Planned: `signin`, `workspace`, `gateway` |
| Agent context (AGENTS.md, CLAUDE.md, docs/) | ✅ Built | |
| Unit tests (Vitest) | ✅ Built | contracts + web, incl. WCAG token-contrast guard |
| Browser tests (Playwright) | ✅ Built | desktop 1440 / tablet 768 / mobile 360, incl. axe-core WCAG 2.1 AA scans |
| CI workflow (GitHub Actions) | 🟡 Pushed, result not observed | Runs on push to `main`; status not visible from the dev container (no `gh` auth) |
| Design system & shell | ✅ Built | Tokens (dark + light), primitives, shell, domain components, charts. See DESIGN_SYSTEM.md |
| Vercel deployments | ✅ Live (protected) | Every push to `main` deploys; viewable only when logged in to Vercel |
| Component preview route | ✅ Built | `/dev/components`, gated by `SI_INTERNAL_ROUTES=1` (404 otherwise), noindex |
| Homepage | ✅ Built | Intent-first hero, real registry figures, 9 sections; research section hidden until publications exist |
| Registry snapshot | ✅ Built | `pnpm --filter web registry:snapshot`: aggregate stats + tracked pilot servers from the Official MCP Registry, validated, committed with provenance |
| Stack Builder | ✅ Live | `/builder`: objective → capabilities (keyword rules, each tied to the user's words; optional LLM reader, off) → candidates from the catalog → eligibility filters (active, hosted endpoint) → greedy set cover → evidence-ordered ties (disclosed). Edit capabilities, priority, servers (remove/replace/restore), individual tools; state in the URL. `/stacks` starter stacks + stacks saved in this browser; `/stacks/<id>` share page with manifest download. In navigation. ADR-006 |
| Stack persistence + APIs | ✅ Live | Migration 0003 (`stacks`, `stack_revisions`, `rate_limits`). `POST /api/recommendations`, `GET /api/capabilities`, `POST /api/stacks`, `GET`/`PATCH /api/stacks/:id` (PATCH needs the edit token), `GET /api/stacks/:id/manifest`. Manifests are recomputed on the server from the builder state, never accepted from clients. Edit tokens: 24 random bytes, stored as SHA-256, compared in constant time, held in an httpOnly cookie by the browser that saved. Rate limits in Postgres: 30 recommendations/min, 20 saves/hour per client (hashed address). 16 KB body limit, strict schemas, errors never echo input |
| Social / SEO | ✅ Built | `metadataBase`, canonical URLs, Open Graph + Twitter cards, generated OG images (site + per report), JSON-LD (`Report` + `Dataset`), LinkedIn/X share links. `robots.txt` + `sitemap.xml` (indexable pages only). Builder, saved stacks and server, tool and publisher pages are noindex (thin or user input). **Indexing is off until launch:** without `SI_ALLOW_INDEXING=1`, robots.txt disallows everything and every page carries `noindex`. These are read at build time, so changing the variable needs a redeploy |
| Catalog ingestion | ✅ Live | Production: loaded by the Vercel production build (`catalog deploy-sync`, ADR-007). **First production load 14 Dec 2026:** 916 pages, 91,560 entries, 0 rejected, ~4 min 15 s, 157 MB in Neon; later production builds run an incremental sync. CLI: `pnpm --filter web catalog sync --full/--incremental`: paginated, retried, rate-limited, validated, deduplicated, provenance + content hash per record, every run recorded in `ingestion_runs`. Full sync: 914 pages, 91,395 entries, 91,383 written, 12 rejected (fixed since: empty env-var names) |
| Capability taxonomy | ✅ Built | 23 capabilities, keyword classification with evidence terms (labelled "Keyword match" in the UI), curated overrides, editorial complement rules |
| Tool discovery (`tools/list`) | ✅ Live (also runs in each production build) | Approved-endpoint allowlist (only `ai.exa/exa`), SSRF guard (DNS + private-range checks, no redirects, size/time caps, credentials stripped), MCP SDK v2. **Live run 13 Dec 2026:** `https://mcp.exa.ai/mcp` returned 2 tools (`web_search_exa`, `web_fetch_exa`), server 3.7.0, negotiated protocol 2025-11-25; both mapped by review (curated) |
| Explorer | ✅ Live | `/explore` (servers/tools views, search, filters, sort, pagination, URL state), `/explore/<registry name>`, `/tools/<server>/<tool>`, `/capabilities`, `/capabilities/<slug>`. In navigation (`explore` is `live`). Server pages are `noindex` until they carry observed evidence (SEO policy, Step 6). Search ignores the `io.github.` namespace scheme (migration 0002) |
| Database | ✅ Live | Postgres 16, plain-SQL migrations with checksums (`db/migrations`), `scripts/dev-db.sh` for a local server. Production: Neon, migrations applied by the production build |
| Research center | ✅ Built | `/research`, `/research/<slug>`. Five publications, each from a versioned dataset with unit-tested CSV/JSON: **"The state of the Official MCP Registry, December 2026"** (`research:registry`, local catalog only), **"How AI agents discover and select tools"** (owner's technical note, PDF served unchanged), **"What AI agents need, what exists, and how they find it"** (`research/agent-capability-lab`, with a static dashboard and a link to the code), **"What it costs to show an AI agent its tools"** (lab experiment E12, modelled costs) and **"How an AI agent chooses between look-alike tools"** (lab experiments E08–E10, measured on Claude Haiku 5.5). The homepage shows the latest three. Findings text is generated from the data |
| Methodology | ✅ Built | `/methodology`: principles, the five data classes (in use / planned), catalog, evidence levels, how recommendations are built, the planned experiment protocol, independence, corrections |
| Publishers | ✅ Built | `/publishers` (offers with honest status tags, namespace lookup, independence FAQ), `/publishers/<namespace>` (registry profile, noindex), `/publishers/submit` |
| Forms (early access, research updates, publisher inquiry) | ✅ Built | Server actions; contract validation with field errors that keep the input; a honeypot; rate limits (5 signups and 3 inquiries per hour per client); stored in Postgres (migration 0004). Repeat signups merge interests. URLs are stored, never fetched. **No emails are sent** (no email service) |
| Funnel analytics | ✅ Built | First-party `/api/events`: same-origin, no cookies, DNT/GPC honoured, daily-rotating salted id, paths only, 2 KB limit, 120/min. Events: `research_viewed`, `intent_submitted`, `recommendation_generated`, `stack_customized`, `signup_submitted`, `publisher_inquiry_submitted` (`benchmark_compared` waits for real comparisons). Weekly funnel view `growth_funnel_weekly`. No dashboard yet: query the view |
| Docs | ✅ Built | `/docs`: public API (beta) reference for recommendations, capabilities and stacks; manifest JSON Schema at `/schemas/stack-manifest.json` |
| Privacy notice | ✅ Built | `/privacy` describes what the code does: forms, saved stacks, analytics, local storage, processors, retention, choices. Names the operator ("Optivio is operated by Jaguar AI") and the contact address |
| Security headers | ✅ Built | CSP, nosniff, referrer policy, frame denial, COOP, permissions policy on every route (`src/lib/security-headers.ts`); HSTS from Vercel. `script-src` keeps `'unsafe-inline'` (streamed inline scripts) |
| Operations endpoints | ✅ Built | `GET /api/health` (database + last catalog sync). Daily Vercel cron `GET /api/cron/maintenance` (07:23 UTC, `CRON_SECRET`): retention pruning + incremental catalog sync under the build's advisory lock. See OPERATIONS.md |
| Environment documentation | ✅ Built | `apps/web/.env.example` lists every variable, defaults and how to generate secrets |
| Benchmarks | 🟡 In-preparation page live | `/benchmarks`: study design, metrics, publication rules and a notify-me signup. **No results exist and none are shown.** The full platform is Step 9 |
| Optivio Lab | ❌ Not started | |
| Gateway | ❌ Not started | |
| Workspace / analytics | ❌ Not started | |

## External dependencies (user-owned)

| Dependency | Needed by | Status |
| --- | --- | --- |
| GitHub repository (remote) | CI, persistence of work | ✅ `easonchen19/stack-intelligence` |
| Managed PostgreSQL | Step 4+ in production | ✅ Supabase `optivio` since 2026-12-15 (see the entry below); before that Neon `neon-camel-saddle` (Free plan: 1 GB storage, 100 CU-hours/month; region iad1, same as the functions) connected to the project for preview and production. Connection strings are sensitive Vercel variables, readable only by builds and functions. `SI_CATALOG_ON_BUILD=1` (production) turns on the build-time load. Local dev: `scripts/dev-db.sh` |
| Network access to `mcp.exa.ai` | Live tool discovery | ✅ Allowed in the `stack-intelligence` dev environment |
| Persistence for signups and inquiries | Step 6 | ✅ Neon (same database): tables `signups`, `publisher_inquiries`, `growth_events` |
| Email service (confirmations, research updates) | After launch | Not chosen. Forms confirm on screen only; nobody is emailed automatically |
| Public contact address (`NEXT_PUBLIC_CONTACT_EMAIL`) | Step 7 | ✅ `eason@jaguarai.ai` (owner-approved), shown on the privacy notice |
| `SI_ALLOW_INDEXING=1` (production only) | Launch | Not set (intentional until go-live) |
| LLM API key (intent decomposition) | Step 5 (optional; rule-based reader is the default) | Not provided. Implemented and tested with a mocked client; enable with `SI_INTENT_LLM=anthropic` + `ANTHROPIC_API_KEY` (server-side fallbacks on refusal enabled) |
| `SI_HASH_SALT` (Vercel, sensitive) | Step 5 rate limits | ✅ Set for production and preview (random, never displayed); hashes client addresses for rate limiting. Since Step 7, deployments without it refuse writes |
| `CRON_SECRET` (Vercel, sensitive) | Step 7 maintenance job | ✅ Set for production (random, never displayed) |
| Vendor API keys (Exa, Tavily, Firecrawl, Brave) | Step 8 | Not provided |
| Model API keys for Optivio Lab | Step 8 | Not provided |
| Frontend hosting (Vercel) | Previews now; launch at Step 7 | ✅ Project `stack-intelligence` (team "eason-9892's projects"), Git-linked to `main`, root `apps/web`, Node 22.x. **All `*.vercel.app` deployments require Vercel login** (`all_except_custom_domains`). |
| Gateway hosting (Railway / Render / Fly.io) | Step 10 | Not provisioned |
| Domain | Launch | ✅ `optivio.dev` (Vercel DNS), attached; `www` redirects to it |
| Error monitoring (e.g. Sentry) | After launch | Not set up; Vercel logs only |
| Mixpanel project (`NEXT_PUBLIC_MIXPANEL_TOKEN`) | Product analytics (opt-in) | ✅ Owner-provided US project; token on Vercel Production only. Events and replays need checking in Mixpanel Live View (not reachable from the build environment) |

## Research findings to carry forward

- **Pilot provider endpoints (observed 13 Dec 2026).** In the Official MCP
  Registry, `ai.exa/exa` and `io.github.firecrawl/firecrawl-mcp-server` list
  remote endpoints. `io.github.tavily-ai/tavily-mcp` and
  `io.github.brave/brave-search-mcp-server` list **packages only**. Optivio Lab
  does not execute local packages, so Stacks A and C need verified official
  hosted endpoints (or a revised configuration) before the pilot can run.
- **Protocol versions in the wild (Step 4).** Exa's hosted server negotiated
  `2025-11-25`, not the 2026-07-28 spec our client prefers. The gateway (Step
  10) must keep version negotiation and test each upstream, not assume the
  latest spec.
- **Registry quality (Step 4).** Keyword classification is useful but noisy;
  the UI labels it as such. Third-party and impersonating servers exist (e.g. a
  `firecrawl-mcp-server` published under an unrelated GitHub account), so the
  explorer always shows the verified namespace and never implies a server is
  official because of its name.
- **Search and the `io.github.` scheme (Step 4, production).** About half the
  registry (46,464 of 90,046 active servers) is published under GitHub-verified
  `io.github.*` namespaces, so a name-based search for "github" matched 46,632
  servers. Migration 0002 removes the scheme from search; "github" now matches
  509, GitHub's own server first. Short substring queries are still broad
  (e.g. "exa" also matches "example"); relevance tuning is a Step 5 input.
- **Recommendation quality (Step 5, real catalog).** Reviewed mappings now cover
  30 well-known servers; everything else is keyword-matched from registry text
  and labelled so. Consequences seen in the starter stacks: "company
  intelligence" and "academic research" are covered only by keyword matches
  (e.g. `ai.adge/nexus` for "competitor"), and equally evidenced servers tie
  (GitHub vs GitLab, Atlassian vs Microsoft Learn for documentation). Ties are
  disclosed and broken by name, never by an invented score. Better evidence
  (Optivio Lab results, more reviewed mappings, observed tools) is what will
  separate them.
- **No-JavaScript limits (Step 5).** Streamed (Suspense) content is revealed
  by a small inline script, so catalog pages and the builder need JavaScript to
  display. Builder controls are still plain links and forms (no client state).
- **Registry report (Step 6, snapshot 14 Dec 2026).** 90,525 active servers
  from 55,825 namespaces. 71% list a hosted endpoint, and 99% of those support
  Streamable HTTP. 91% of namespaces publish one server, and the ten largest
  publish 17% of the registry. For 16 well-known providers, 295 third-party
  entries use their names against 19 of their own. 42% of servers list a
  version published in the last 30 days. Implications for later steps:
  - the gateway can assume Streamable HTTP;
  - provenance must stay namespace-based;
  - the catalog must keep re-syncing.
- **Postgres regex limit (Step 6).** Postgres regular expressions reject
  repetition counts above 255 (`{0,299}`). The first version of the
  `growth_events.path` check failed every insert. Lengths are now checked
  with `char_length`. The browser tests caught it before deploy.
- **Registry scale.** 89,500 active servers from 55,061 namespaces, 71% with a
  remote endpoint. Step 4 ingestion must be incremental (cursor + `updated_since`),
  rate-limited, and must not load everything into the browser.

## Release gates

### `PUBLIC_RESEARCH_READY`: ✅ Passed: launched 2026-12-14 on https://optivio.dev

Everything the code controls passed in Step 7 ([QA_REPORT.md](QA_REPORT.md)). The
one open item needs a logged-out browser (the owner).

- [x] Public routes implemented and responsive (Step 7: 22 routes × 5 widths, no overflow, CLS ≤ 0.054)
- [x] Real, source-attributed catalog data (no fabricated records; Step 7 data-integrity audit)
- [x] Functional stack recommendation experience (Step 5: live builder on the production catalog, saved stacks, APIs)
- [x] Research publications and methodology are real (Step 6: one report computed from a versioned registry dataset with public downloads; methodology describes only what runs, and marks the planned protocol as planned)
- [ ] Early-access and publisher forms persist to a real destination (Step 6: verified against Postgres in the browser and standalone tests; **a submission on the production deployment still needs checking**. My fetch tool can't post forms)
- [x] Security review (Step 7: headers added, fail-closed salt, cron auth, retention job, no CORS, no secrets in the repo, `pnpm audit` clean)
- [x] SEO: metadata, canonical URLs, OG images, sitemap, robots (Step 6; indexing stays off until `SI_ALLOW_INDEXING=1` is set at launch)
- [x] Public contact address provided by the owner and set as `NEXT_PUBLIC_CONTACT_EMAIL`; operator named on the privacy notice and footer
- [x] Scheduled cleanup so retention holds without traffic (Step 7: daily job prunes usage events > 395 days, rate limits > 1 day, publisher inquiries > 24 months)
- [x] Accessibility checks and keyboard testing (Step 7: 88 axe scans, 0 violations; Lighthouse a11y 100 on six key pages; keyboard e2e)
- [x] Production frontend build verified (Step 7 deploy, browser-checked behind Vercel login)
- [x] Deployment verified at the public URL (optivio.dev: pages, robots, sitemap, health, `/dev` 404, `www` redirect; checked through Vercel's fetch, which carries a share token, since this container can't reach the domain directly)
- [x] `SI_INTERNAL_ROUTES` set to `0` in Production and Preview; `/dev/components` returns 404 on optivio.dev
- [x] Deployment protection: custom domain public, `*.vercel.app` stays behind Vercel login
- [x] Scheduled catalog refresh between deploys (Step 7: daily cron, `CRON_SECRET` set)
- [x] Confirmed: preview deployments use the **production** database (same `DATABASE_URL`). Preview builds never write; a form submitted on a preview would. Only `main` is deployed; fix before using branches (OPERATIONS.md)

### `LIVE_GATEWAY_READY`: ❌ Not passed

- [ ] Workspace authentication
- [ ] Encrypted BYOK credential storage
- [ ] Workspace isolation tests (cross-workspace access rejected)
- [ ] Live upstream calls with authorized credentials
- [ ] Tested agent clients (each advertised client verified)
- [ ] Quotas and rate limits
- [ ] Monitoring, health checks, and execution telemetry

> Never mark `LIVE_GATEWAY_READY` passed on mock tests alone.

## Verification log

### Step 1: Foundation (2026-12-13)

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` | ✅ pass (2 packages) |
| Typecheck | `pnpm typecheck` | ✅ pass (2 packages) |
| Unit tests | `pnpm test` | ✅ 18 passed (contracts 15, web 3) |
| Build | `pnpm build` | ✅ JSON Schema export (16) + Next.js production build |
| Schema drift | `pnpm --filter @stack-intel/contracts schemas:check` | ✅ up to date |
| E2E | `pnpm test:e2e` | ✅ 6 passed (3 viewports × 2 tests) |

### Step 2: Design system and shell (2026-12-13)

| Check | Command | Result |
| --- | --- | --- |
| Format | `pnpm format:check` | ✅ all files formatted |
| Lint | `pnpm lint` | ✅ pass |
| Typecheck | `pnpm typecheck` | ✅ pass |
| Unit tests | `pnpm test` | ✅ 136 passed (contracts 15, web 121; web includes 100+ token-contrast assertions) |
| Build | `pnpm build` | ✅ `/` static, `/dev/components` partial prerender, proxy built |
| E2E | `pnpm test:e2e` | ✅ 55 passed, 2 skipped (mobile-only menu test on desktop/tablet) |
| Accessibility | axe-core WCAG 2.1 A/AA, `/` and `/dev/components`, dark + light, 3 viewports | ✅ 0 violations |
| Overflow | 1440 / 768 / 360 | ✅ none |
| Internal route gate | production server without `SI_INTERNAL_ROUTES` | ✅ `/dev/components` → 404 |

Issues found and fixed during visual QA: chart value labels overlapping CI
whiskers; unknown bar values not labelled; uneven scatter ticks; an
absolutely-positioned screen-reader label escaping its table and causing
horizontal overflow at 360px; chart-fill label contrast below AA; light-mode
positive badge contrast (4.38:1); a horizontally scrollable command that wasn't
keyboard-focusable; header items wrapping in narrow containers.

### Step 3: Production homepage (2026-12-13)

| Check | Command | Result |
| --- | --- | --- |
| Format / lint / typecheck | `pnpm format:check && pnpm lint && pnpm typecheck` | ✅ pass |
| Unit tests | `pnpm test` | ✅ 146 passed (contracts 15, web 131) |
| Build | `pnpm build` | ✅ `/` and `/opengraph-image` static; `/builder` partial prerender |
| E2E | `pnpm test:e2e` | ✅ 109 passed, 2 skipped (mobile-only menu test on desktop/tablet) |
| Journeys | typed objective → `/builder`; example chip (with and without JS) → `/builder`; empty objective blocked; in-page CTAs; HTML-injection rendered as text; 500-char cap | ✅ |
| Accessibility | axe WCAG 2.1 A/AA on `/`, `/builder`, `/dev/components`, both themes, 3 viewports; no duplicate ids | ✅ 0 violations |
| Data integrity | homepage figures equal the committed registry snapshot; pilot shows "Not measured"; no research section without publications | ✅ |

Found and fixed during QA: a duplicate `id="intent"` left the objective
textarea without an accessible name (axe no longer checks duplicate ids, so a
dedicated test now guards all pages); pilot design figures took a full screen on
phones (now one row); the configurations table hid the endpoint status off-screen
on phones (now cards); "Unknown" replaced by "Not measured" where a study simply
has not run; placeholder tool names unified across diagram and integration
preview; the OG image initially rendered per-request (fonts now read at build).

Screenshots: [`docs/screenshots/step-3/`](screenshots/step-3/), with the home
page at 1440 (dark, light) and 360, the benchmark section at 1440 and 360, the
builder, and the OG image.

### Step 3 hotfix: `/builder` crashed in production (2026-12-13)

**Symptom.** On the deployed site, the homepage example chips and capability
blueprint cards led to "Something went wrong" (or the navigation did nothing).
Opening `/builder` directly failed too. The homepage itself was fine.

**Root cause.**
1. Every page inherits the root `opengraph-image.tsx`, so building a page's
   `<meta og:image>` imports that module.
2. `/builder` is rendered on demand (it reads the query string), so that import
   happens at request time on Vercel. The homepage is static, so it happened at
   build time instead.
3. The module read its fonts **at module scope** from
   `process.cwd()/node_modules/geist/...`. With pnpm that path is a symlink.
   Vercel's function bundle keeps the font only at its real store path
   (`node_modules/.pnpm/geist@…/…`), so the read failed with `ENOENT` and the
   streamed render errored (`E{"digest":"4292035892"}`).

**Why tests missed it.** Local and CI servers run on a full `node_modules`
where the symlink exists. The post-deploy check looked at HTTP status (200 for
streamed pages) and page text, not the browser outcome.

**Fix.** The OG fonts ship inside the app (`apps/web/assets/og`, SIL OFL 1.1
licence included) and are loaded lazily inside the image function. They are
listed in `outputFileTracingIncludes`.

**Guards added.** `pnpm --filter web test:e2e:standalone` runs the journeys
against a standalone build (traced files only). It **fails on the original
code** (5 of 48) and passes on the fix (48/48), and is now in CI. A new test
clicks every blueprint card. AGENTS.md now has rules for runtime file access
and post-deploy verification.

### Design refresh: OpenRouter-inspired look (2026-12-13)

At the owner's request, the visual direction now follows the *feel* of
OpenRouter's landing page. We studied it from live screenshots (network access
granted through a dedicated `stack-intelligence` environment):
- light-first, OS-preference aware;
- violet accent (our own hue);
- bold, tight headlines;
- an orbit-style hero graphic;
- alternating feature rows with product-UI panels.

No third-party branding, logos or copy are used, and all figures stay real and
sourced.

| Check | Result |
| --- | --- |
| Token contrast (both themes, now parsed separately) | ✅ 112 assertions |
| Unit tests | ✅ 147 (contracts 15, web 132) |
| E2E | ✅ 121 passed, 2 skipped |
| Standalone (deployment-shaped) e2e | ✅ 54 passed |
| axe WCAG 2.1 AA, both themes, 3 viewports | ✅ 0 violations |

Found and fixed: the token test matched the `@custom-variant` line instead of
the dark block, so dark mode had been checked against light tokens (fixed, and
now guarded); invalid `<dl>` nesting in the registry panel (axe); a hard edge
on the hero haze; orbit labels colliding with dots and the centre tile.
Screenshots: [`docs/screenshots/design-refresh/`](screenshots/design-refresh/).

### Hero galaxy animation (2026-12-13)

The static orbit was replaced by an animated "galaxy" modelled on OpenRouter's
hero motion: a canvas plus transformed HTML nodes. See the motion spec in
DESIGN_SYSTEM.md.

| Check | Result |
| --- | --- |
| Unit tests | ✅ 153 (contracts 15, web 138, incl. 6 geometry) |
| E2E | ✅ 127 passed, 2 skipped (incl. animates, reduced-motion still, aria-hidden) |
| Standalone e2e | ✅ 58 passed |
| Frame rate (headless Chromium) | 61 fps, no console errors |

Screenshots: `docs/screenshots/design-refresh/hero-galaxy-{light,dark}.png`.

### Step 4: Catalog and explorer (2026-12-13)

- **Data:** full sync of the Official MCP Registry into local Postgres (91,383
  servers; 90,046 active; 155 MB, inside Neon's free 0.5 GB). Incremental sync
  verified (1 page, 47 updates).
- **Unit tests:** 177 passed (registry parsing/normalization, classification,
  discovery policy + SSRF guard, MCP client against an in-process v2 server,
  URL state, provider-logo verification).
- **Browser tests:** 178 passed, 2 skipped (phone-only), incl. catalog journeys
  against a synthetic fixture (`data/fixtures/catalog-fixture.json`, loaded only
  into local databases) and axe WCAG 2.1 AA scans of 4 catalog pages in both
  themes. Standalone (deployment-shaped) build: 92 passed, incl. the catalog.
- **Manual review:** explorer pages at 1440/768/360 against the real catalog,
  no horizontal overflow; fixed a wrong "not on the approved list" message for
  approved-but-not-yet-discovered servers.
- **Homepage (user request):** provider logos in the galaxy (8 providers, each
  with an active server under its own verified namespace, re-checked by
  `pnpm --filter web logos:verify`; no-affiliation note in the hero) and
  scroll-linked reveals (CSS only, off under reduced motion).
- **Live discovery:** Exa returned 2 real tools; keyword classification
  mis-tagged `web_fetch_exa` as web search (its description names the search
  tool), fixed with reviewed mappings.
- **Production deploy (93efccf):** READY; homepage logos and note present, no
  error digests, catalog pages show "isn't connected here", no runtime errors.
- **Production data (14 Dec 2026):** the user connected Neon
  (`neon-camel-saddle`, iad1) to the project. Its connection strings are
  sensitive (unreadable outside Vercel), so production builds load the catalog
  (`catalog deploy-sync`, gated by `SI_CATALOG_ON_BUILD=1`). Rehearsed first
  against an empty local Postgres: full load 293 s, second run incremental in
  4 s; skip paths (local, preview, flag off) and the no-database failure tested.
  Production build `dpl_6ecwHs77…` (878f3c4): migrations applied, full sync
  916 pages / 91,560 entries / 0 rejected in ~4 min 15 s, Exa discovery 2 tools,
  157 MB; build READY in ~4.6 min.
- **Production checks (via authenticated fetch):** `/explore` shows
  "1–24 of 90,223 servers" with Explore marked current in the header;
  `/explore/ai.exa/exa`, `/tools/ai.exa/exa/web_search_exa` and
  `/capabilities/web-search` render their real content; no error digests on any
  page.
- **Found by making Explore live:** the header's active-link state called
  `usePathname()` outside Suspense, which fails prerendering of dynamic routes
  under Cache Components (caught by the build, never deployed). Links now render
  statically; only the active state reads the URL. Test added.
- **Found in production:** "github" matched 46,632 servers through the
  `io.github.` namespace scheme; fixed by migration 0002 (see findings). After
  deploy (`dpl_J9AJ…`, 5daa1fa): migration applied on Neon in ~4 s, "github"
  returns 510 servers in production.
- **Runtime log noise:** `pg` logged an SSL-mode security warning on each cold
  start, which Vercel counted as a runtime error. Connection strings now pin
  `sslmode=verify-full` (the behaviour `require` already had; also prevents
  the weakening planned for pg v9). After deploy (29c0893): no runtime errors.

### Step 5: Stack Builder (2026-12-14)

- **Unit tests:** 246 passed (contracts 15, web 231), incl. the rule-based
  reader (homepage examples, whole-word matching, cited phrases), the engine
  (fewest servers, pins, removals, local-only exclusion, ties, alternatives,
  no scores), builder URL state (bounds, validation, round-trip), manifests
  (contract-valid, read-only, evidence per claim), API input (415/413/400
  without echoing input) and the optional LLM reader (mocked: grounding check,
  refusal and invalid output fall back to rules).
- **Browser tests:** 248 passed, 4 skipped with the fixture catalog (builder
  journeys: recommendation, remove/restore, tool selection, add/remove
  capabilities, priority, pinned ineligible server, save → share → manifest →
  new revision, read-only view from another browser, starter stacks, API
  create/read/edit-token checks, rate limiting, axe WCAG 2.1 AA on `/builder`,
  `/stacks` and a saved stack in both themes). Without a database: 130 passed.
  Standalone (deployment-shaped) build incl. builder: 139 passed.
- **Found by the browser tests:** a server the user added that was ineligible
  (e.g. local-only) was dropped silently (now reported with the reason); adding
  back a removed capability did nothing; editing a saved stack and saving made
  a new stack instead of a revision (the stack id is now part of builder
  state). All fixed with tests.
- **Manual review** against the real local catalog at 1440/768/360, both
  themes: no horizontal overflow, no console errors. Fixed a clipped column in
  the alternative-stacks table, added a "jump to your stack" link on small
  screens, and cut generated stack names at word boundaries.
  Screenshots: `docs/screenshots/step-5/` (builder at 1440/768/360 in both themes,
  starter stacks, a saved stack).
- **Production deploy (`dpl_3S5m…`, 60ad8ac):** build applied migration 0003 on
  Neon, synced incrementally (274 entries), applied 35 reviewed mappings and
  re-discovered Exa's 2 tools; READY in ~33 s. Checked via authenticated fetch:
  `/builder?example=company-intelligence` composes 4/4 capabilities with 3
  servers (Exa, Neon, AdgeAI) from the production catalog; `/stacks` shows all 5
  starter stacks (2/2, 4/4, 2/2, 2/2, 1/1); `/api/capabilities` returns real
  counts; no error digests; no runtime errors. Saving a stack in production was
  not exercised from here (the fetch tool can't post forms); it is covered by
  the browser and standalone tests against Postgres.

### Step 6: Research center, publishers, forms, analytics, SEO (2026-12-14)

- **Unit tests:** 275 passed (contracts 15, web 260). New coverage:
  - the report dataset: the public JSON equals the page data, the CSV equals
    `toCsv`, and inconsistent tables are rejected;
  - findings are computed from the data and change when it changes;
  - every publication has its dataset files;
  - form parsing (normalisation, field errors, https-only URLs, taxonomy
    capabilities, URL length, honeypot, source paths);
  - analytics (DNT/GPC, a daily-rotating id with no address, paths without
    query strings, confidential props rejected, strict bodies);
  - builder funnel events (counts only, never objective text);
  - the indexing gate, robots and sitemap contents, share URLs, contact
    email validation.
- **Browser tests (fixture catalog + Postgres):** 365 passed, 4 skipped (phone-only checks), 0 failed (3 widths). New spec
  `e2e/growth.spec.ts`:
  - the research list, report and findings, working CSV/JSON downloads
    (content-type and body checked), JSON-LD, canonical, share links, the
    report's OG image, unknown report → not found;
  - benchmarks show no figures; methodology sections;
  - signup stored in Postgres; a repeat signup merges interests; invalid input
    keeps values; the honeypot stores nothing; a publisher inquiry is stored
    with its capabilities; a non-https URL is rejected;
  - a report view records one event with no query string; `/api/events`
    returns 400 for confidential props and unknown events, 403 cross-origin,
    204 under DNT, 413 for oversized bodies;
  - robots.txt blocks crawling before launch, the sitemap lists public pages,
    and pages carry noindex;
  - no horizontal overflow at 360/768/1440.

  Accessibility: axe WCAG 2.1 AA scans of all 9 new pages in both themes at
  three widths, plus homepage link checks (every internal link resolves).
  Standalone (deployment-shaped) build: 181 passed, 1 skipped, 0 failed (desktop + mobile, incl. the new spec).
- **Found and fixed during verification:**
  - **Every analytics insert failed.** The `growth_events.path` check used a
    regex repetition count above Postgres's limit of 255. It now checks
    `char_length`.
  - The standalone build didn't include `public/`, so downloads returned 404
    there. Vercel serves `public/` from its CDN, so production was unaffected.
    The copy script now includes it.
  - The download test had passed on desktop only because an unknown path
    under `/research` streams a not-found page with HTTP 200. The test now
    checks content type and body.
  - The compact signup squeezed its email field in the narrow research
    sidebar; it now stacks using a container query.
  - The benchmark metrics grid left an empty cell.
  - The report's reproduction notes assumed access to our code. They now
    point to the public registry API first.
- **Manual review** against the real local catalog (90,525 servers) at
  1440/768/360: no console errors, no overflow.
  Screenshots: `docs/screenshots/step-6/`.
- **Production deploy (`dpl_12Xc…`, 3025887):** READY. The build applied
  migration `0004_growth.sql` on Neon, then ran an incremental sync (216
  entries, 0 rejected). Fetched through Vercel's authenticated fetch:
  `/`, `/research`, the report, `/benchmarks`, `/methodology`, `/publishers`,
  `/early-access`, `/docs` and `/privacy` render with the expected h1 and no
  error digests; robots.txt is `Disallow: /`; the sitemap lists the 12 public
  pages, 23 capabilities and the report; the CSV download returns
  `text/csv` with the published dataset. Runtime errors in the hour after
  deploy: none. Form submission in production is still unchecked (the fetch
  tool can't POST).

### Step 7: QA, security, performance, launch preparation (2026-12-14)

Full report: [QA_REPORT.md](QA_REPORT.md). Operations and go-live steps:
[OPERATIONS.md](OPERATIONS.md).

- **Added:** security headers; `/api/health`; daily maintenance cron
  (retention + incremental catalog sync, `CRON_SECRET`); fail-closed hash salt;
  `.env.example`; journey tests A, B, C, F, G (also in the standalone suite);
  overflow and layout-shift tests.
- **Fixed:** header overflow at 390px; footer layout shift on streamed pages
  (CLS 0.51 → ≤ 0.054); hero galaxy start frame (overlaps on phones, nodes over
  the intent card); hover-only in-text links; disabled pagination contrast;
  filter heading order; builder link target size; server pages' generic meta
  description; publisher-inquiry retention not enforced.
- **Refactor:** registry sync moved to `src/server/catalog/sync.ts`, shared by
  the CLI, the build and the cron (writer and registry client moved with it).
- **Results:** unit 301 passed; browser 397 passed, 8 skipped; standalone 203
  passed, 3 skipped; 0 axe violations in 88 scans; `pnpm audit` clean.
- **Production check** (deploy `dpl_vpqwxWdVemxeC6h9vURvzoPeZZBL`, commit
  `9f56f52`, through the Vercel-authenticated fetch): build ran the incremental
  catalog sync (118 entries written, 0 rejected; Exa tools re-discovered);
  `/api/health` → `ok`, database `ok`; security headers present (CSP, HSTS,
  `X-Frame-Options: DENY`, `nosniff`, referrer and permissions policies);
  `/api/cron/maintenance` without the secret → 401; `robots.txt` → `Disallow: /`
  (pre-launch); `/`, `/builder?example=company-intelligence`,
  `/explore?q=github`, `/explore/ai.exa/exa`, `/research`, the registry report,
  `/benchmarks` and `/publishers/submit` → 200 with no render-error digests;
  runtime errors and warnings for the deployment: none. Not checked from here:
  logged-out access (blocked by Vercel login until go-live) and a real form
  submission in production (the fetch tool is GET-only).

### Rebrand: Stack Intelligence → Optivio (2026-12-14)

- The owner bought `optivio.dev` (at Vercel, DNS on Vercel) and chose **Optivio**
  as the product name.
- Every visitor-facing mention now comes from `site.name`: page titles and
  descriptions, the header wordmark and its label, the footer, share images,
  the privacy note on the signup form, the report author ("Optivio Research"),
  the "Reviewed by" label and the JSON Schema ids (`optivio/...`). Names sent to
  other services changed too: registry user agent `OptivioCatalog/0.1`, MCP
  client name `optivio-catalog`, database `application_name` `optivio-web`.
- Kept on purpose: the repository, Vercel project and `*.vercel.app` URLs, the
  `@stack-intel/*` package names, the `SI_*` environment variables, and applied
  migration `0001` (its checksum must not change).
- The logo mark (three stacked bars) is unchanged and still fits the product.
- `optivio.dev` was attached afterwards (see the launch entry below).


### Public launch on optivio.dev (2026-12-14)

- Owner decisions: contact `eason@jaguarai.ai`; operator line "Optivio is
  operated by Jaguar AI" (privacy notice section "Who runs this site" and the
  footer, from `site.operator`). Commit `9ef2ef1`, with a browser test.
- Vercel settings: `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_SITE_URL=https://optivio.dev`,
  `SI_ALLOW_INDEXING=1`, `SI_INTERNAL_ROUTES=0`; `www.optivio.dev` added as a
  308 redirect. `optivio.dev` itself had been attached at about 18:17 UTC,
  during the purchase, so it was public from then on the previous build
  (indexing still off).
- Verified on optivio.dev (deploy `dpl_G3vBwYiadbK6TJpnLh7wKxkmWi7T`, `9ef2ef1`):
  `/`, `/privacy` (operator, `mailto:eason@jaguarai.ai`, canonical
  `https://optivio.dev/privacy`), `/explore?q=github`, `/builder?example=company-intelligence`
  (noindex, as intended), the registry report: all 200, no `digest` markers,
  no error screens, old name absent. `robots.txt` allows crawling except
  `/api/ /dev/ /stacks/ /builder` and points at `https://optivio.dev/sitemap.xml`;
  the sitemap lists 37 optivio.dev URLs; `/api/health` ok; `/dev/components` 404;
  `www.optivio.dev/research` → 308 → `optivio.dev/research`.

### Homepage polish after launch (2026-12-14)

- **Pilot study panel** (homepage and `/benchmarks`): the amber "no remote
  endpoint listed" warnings and three "Not measured" cells read like a broken
  product. The panel now shows the study design (10 tasks, 3 stacks, 2 models,
  60 runs), each stack as **Planned**, and the measures. Nothing is presented
  as a result. `/benchmarks` keeps the registry readiness per provider in
  neutral wording ("Hosted endpoint listed" / "Endpoint to verify").
- **Naming:** visitor-facing copy says "Optivio Lab" (from `site.name`) instead
  of "Stack Lab". Internal identifiers (`services/lab`, source id `stack_lab`)
  keep the working name.
- Tests: unit 309 passed; browser 400 passed, 8 skipped (home test updated,
  new `/benchmarks` readiness test); standalone 207 passed, 3 skipped.

### Incident: scanner burst exhausted the database (2026-12-14)

- **What happened.** At 18:27 UTC, about ten minutes after the domain went
  public, a single client sent ~200 requests to `/explore` (with variants such
  as `/explore%5C`) within two minutes. Runtime log: 21 error groups in 3 s,
  "out of memory" (HashBatchContext, MemoizeHashTable), "could not resize
  shared memory segment … No space left on device", "lost connection to
  parallel worker", plus one on `/stacks` and one on a server page. Affected
  requests rendered the catalog error state; nothing crashed.
- **Cause.** Each `/explore` render runs up to five catalog queries at once;
  Postgres gave them parallel workers (extra processes with their own memory
  and dynamic shared memory), multiplied across server instances, on the
  smallest Neon compute.
- **Fix (`894ac1a`).** Migration `0005` turns parallel query off for the app
  role; `catalogQuery` shares identical in-flight catalog queries and reuses
  results for 60 s per instance (failures never cached, rows deep-frozen);
  default pool 5 → 3.
- **Measured locally** (full catalog, 91,868 servers): default list query
  1,243 ms with parallel workers vs 197 ms without (cold). Replaying 200
  concurrent `/explore` requests against a production build: before, 114
  error pages (pool-wait timeouts; the database itself stayed at 3 active
  queries); after, 0 errors, 9.4 s → 4.9 s for the whole burst.
- **Not reproducible here:** the Neon memory limit itself (local Postgres has
  more memory). Production is watched through the runtime error log.
- Tests: unit 15 + 294 (8 new for the cache), browser 400 passed / 8 skipped,
  deployment-shaped 205 passed / 3 skipped; lint, typecheck, format, build clean.

### Vercel Analytics, Speed Insights and preview deployments (2026-12-15)

- **Vercel Web Analytics and Speed Insights** (`@vercel/analytics` 2.0,
  `@vercel/speed-insights` 2.1), rendered only when `VERCEL_ENV=production`.
  Both load same-origin scripts (`/_vercel/insights`, `/_vercel/speed-insights`),
  so the CSP is unchanged. A shared `beforeSend` drops events under Do Not
  Track / Global Privacy Control and redacts the address
  (`analytics-redact.ts`: only `utm_*` query parameters kept, fragment and
  credentials removed, `/stacks/<id>` → `/stacks/[id]`, `/api` and `/dev`
  never sent). Privacy notice updated (15 December 2026). Owner action:
  enable both in the Vercel dashboard, or Vercel records nothing.
- **Preview deployments.** Previews already build for every non-`main`
  branch, but they share the production database. New guard
  (`previewWritesBlocked`): on `VERCEL_ENV=preview`, sign-ups, inquiries,
  saved stacks and funnel events are refused with an explicit message unless
  `SI_PREVIEW_DB_ISOLATED=1` (set only after Neon gives previews their own
  branch). Workflow documented in `docs/OPERATIONS.md`.
- Locally with `VERCEL_ENV=production` the analytics scripts 404 (they exist
  only on Vercel), so the CSP and console-error tests fail in that mode by
  design; the normal suites don't render them.
- Tests: unit 15 + 303 (6 redaction, 3 preview guard); browser 403 passed,
  8 skipped; deployment-shaped 207 passed, 3 skipped.

### Production database: Neon → Supabase (2026-12-15)

- **Why:** owner request; the owner created the Supabase project `optivio`
  (Pro plan, Micro compute, US East) and connected it to the Vercel project for
  production and preview (env prefix `SUPABASE_POSTGRES`).
- **Connection choice** (`src/server/db/connection.ts`): `SI_DATABASE_URL`,
  then the Supabase variables (pooled for pages, session for migrations and
  the sync lock), then `DATABASE_URL`/`POSTGRES_URL`. Supabase TLS is verified
  against the Supabase Root 2021 CA bundled in `supabase-ca.ts` (SHA-256
  `80:70:25:AD:…:CA:FA`, valid to 2031-04-26), because Node doesn't trust it and
  `sslmode` in the URL would otherwise override the TLS options. Through the
  transaction pooler, the per-query timeout is client-side (`query_timeout`).
- **Data API lockdown:** after every migration run, RLS is on for every table
  (no policies) and `anon`/`authenticated` hold no grants (`restrictDataApi`).
- **Visitor data copied once** at the first Supabase production build
  (`copy-visitor-data.ts`, migration `0006` table `data_migrations`): sign-ups,
  inquiries, funnel events, stacks and revisions, ids kept, identity sequences
  moved past them, all in one transaction; a failure fails the build, so
  production stays on Neon. Rehearsed locally against a mock of Supabase's
  default grants: ids and JSON intact, next ids continue, second run skipped,
  no table left without RLS, no `anon`/`authenticated` grants.
- **Health** now reports `schema: "missing"` (503) for a reachable but
  unmigrated database, so a new database isn't mistaken for an outage.
- **Neon kept** connected but unused, as a fallback (see `docs/OPERATIONS.md`).
- **Not verifiable from here:** Supabase's dashboard (backups, branching
  settings) and the connection strings themselves (never decrypted).

### Mixpanel product analytics and Session Replay (2026-12-15)

- **Owner request:** Mixpanel with the owner's US project token, 10 named
  events, then Session Replay ("record_sessions_percent: 100"). Owner choices:
  consent banner, US region, no autocapture, the early-access form's real
  role values and no company-size field.
- **SDK:** `mixpanel-browser` 2.87.0, loaded lazily in the browser only after
  "Allow"; nothing loads, is stored or sent before. DNT/GPC: never asked.
  Withdrawing on the privacy page stops replay and tracking and deletes
  Mixpanel's browser storage. Tracking plan and rules:
  `docs/DATA_CONTRACTS.md` → "Product analytics".
- **Events:** 7 of 10 implemented from real data; 3 have no source of truth
  yet and are not sent (`early_access_granted`: no access-granting system;
  `stack_benchmark_run_started` / `stack_benchmark_completed`: no benchmark
  runner until Step 8). `company_size_band` is omitted (no form field).
- **Replay:** every consenting visitor, all text and inputs masked, media
  blocked, console/network/canvas off; never in `/builder`, `/stacks/*` or on
  search pages, because those addresses carry what visitors typed. A test
  types a marker objective and checks it appears in no request.
- **Security:** CSP `connect-src` adds `https://api-js.mixpanel.com` only
  when a token is configured.
- **Found by the build:** the consent component reads the path in the root
  layout, which Cache Components rejects outside `<Suspense>` (CI builds with
  a dummy token, so CI would have failed). Wrapped in `<Suspense>`.
- **Tests:** unit tests for every property builder; `e2e/mixpanel.spec.ts`
  (18 tests over 3 viewports, Mixpanel's API intercepted): no request before a
  choice, decline sends nothing, `landing_viewed` props and URL redaction,
  replay on the homepage, builder events with the objective in no request,
  blueprint template/use-case area, early-access domain and role (never the
  address), withdrawal clears storage. Every other e2e test runs as a visitor
  who declined (preset in `playwright.config.ts`).
- **Results (local, built with a dummy token):** unit 15 + 333 passed; full
  browser suite 421 passed, 8 skipped; standalone 207 passed, 3 skipped;
  Mixpanel/a11y/home rerun after the banner change 147 passed. Axe on the
  banner itself (not covered by the suite, which presets "declined"): no
  violations in either theme at 1440/768/360; no horizontal overflow.
- **Phone layout:** the first banner covered the hero box at 360px; its text
  is shorter below 640px (136px tall, was 192px).
- **Production (`7766601`, 2026-12-15), real browser, Mixpanel's API
  intercepted so no test data reached the project:** CSP `connect-src 'self'
  https://api-js.mixpanel.com`; banner shown with 0 requests before a choice;
  after "Allow", `landing_viewed` with the owner's token, `source` from
  utm_source, `visitor_type: new`; a replay batch from the homepage; the
  builder sent `agent_job_started` (`company_intelligence` /
  `market_intelligence`), `agent_job_defined`, `capability_matching_ran`,
  `stack_composed` (3 servers, `candidate`) and **no** replay batch; no
  console errors; no runtime errors. `optivio.dev` was added to this
  environment's allowed hosts for these checks (owner-approved).
- **Not verifiable from here:** that events arrive in the owner's Mixpanel
  project (Live View). The owner should check it after clicking "Allow" on
  optivio.dev.


### Research: "How AI agents discover and select tools" (2026-12-15)

- **Owner-supplied technical note** (PDF v1.0, 3 pages, read in full before
  publishing): an offline BM25 retrieval study over 9,971 tool definitions
  from a historical AutomateLab MCP catalog export. No tool or model was
  invoked; it measures retrieval and definition-token footprint only.
- **Published at** `/research/how-ai-agents-discover-and-select-tools`:
  findings, pipeline, both tables with charts, methodology, limitations,
  reproduction, next step and references (links taken from the PDF). The PDF
  is served unchanged (`public/research/agent-tool-discovery-2026-12.pdf`,
  checked by hash in a test); the aggregate tables are also CSV and JSON.
- **Data class:** controlled experiment (offline). Category "Technical note",
  so it isn't mistaken for the execution benchmark, which still hasn't run.
  No observation date is shown because the source export doesn't state one.
- **Integrity checks (unit tests):** every printed figure is recomputed from
  the dataset (+95.9%, 2,193 → 4,296.5, all Hit@K values); the schema
  rejects tables that don't reconcile (96 rankings, 576 observations, the
  sweep and metadata tables agreeing at K = 5).
- **Not published:** the research scripts and tool inventory. The page says
  so and shows the inventory's SHA-256 for when they are.
- **Report page generalized:** each publication names its body, sources,
  optional PDF and optional observation date; the share image footer uses
  the publication's own source.
- **Tests:** unit 15 + 337 passed; research/a11y/smoke/home browser tests
  222 passed; standalone 209 passed, 3 skipped. No horizontal overflow at
  1440/768/360.

### Research: "What AI agents need, what exists, and how they find it" (2026-12-16)

- **Source:** the research lab in `research/agent-capability-lab` (code,
  pinned datasets, experiments E01–E07 and E11, validation). `run.py
  web-export` writes the page's aggregate JSON and CSV; the dashboard is the
  lab's `reports/dashboard.html`, copied unchanged.
- **Published at** `/research/agent-capability-intelligence-supply-demand-discovery`:
  six findings, sources table with revisions and redistribution terms,
  supply, demand, supply–demand alignment, retrieval (recall@10 with 95% CIs,
  five pre-registered hypotheses, catalog-scale comparison), limitations,
  reproduction and attribution. Downloads: CSV, JSON, a static dashboard
  (`public/research/agent-capability-intelligence-2026-12-dashboard.html`)
  and a link to the code on GitHub.
- **Data class:** controlled experiment (offline); supply and demand charts
  are marked observed public configurations. No MCP tool, server or model was
  run. The model-selection experiments (E08–E10) were not run for this
  report; they ran on 2026-12-16 and are published as their own note (see
  below). The page now links there and still shows no model results.
- **Restricted sources:** Cohere ATE and Glama-originated text appear only as
  aggregate counts. All public files were scanned against every restricted
  description and ATE prompt before publishing: no matches (one false
  positive, the public registry URL in our own license note).
- **Integrity checks (unit tests):** the schema rejects data that doesn't
  reconcile (stream totals, alignment classes summing to referenced tools,
  every recall inside its interval and at most its hit rate, hypothesis
  differences, verdicts and means matching the recall table); the public
  JSON equals the page's data and the CSV agrees with it.
- **Fixed while publishing:** the export counted all 152,164 known providers
  where the page needed the 15,307 with observed tools; the CSV used CRLF
  line endings; a dashboard tile showed "NaN" source inconsistencies (it
  formatted a list as a number; it now counts it).
- **CI:** main had failed lint since the Mixpanel change (setState inside an
  effect in the consent hook). The hook now uses `useSyncExternalStore`, with
  the same behaviour, including a choice that holds for the page when storage
  is blocked.
- **Tests:** research unit tests 16 passed; lab tests 21 passed; full browser
  suite with the test database and a dummy Mixpanel token 439 passed,
  8 skipped. No horizontal overflow or console errors at 1440/768/360 on the
  report, the research index, the homepage and the dashboard.
### Research: "What it costs to show an AI agent its tools" (2026-12-16)

- **Source:** lab experiment E12 (`research/agent-capability-lab/experiments/e12_exposure_cost.py`),
  built on the committed E03, E05, E06 and E07 results. For each of the 400
  held-out MCP-Atlas tasks: tool-definition tokens per request under five
  exposure strategies (all 220 tools; top 20, 10 and 5 by the frozen
  capability-aware retriever; the task's own tools), times the task's model
  turns (reference steps + 1), priced at Anthropic list input prices
  (Haiku 5.5, Sonnet 5.5, Opus 5.5, as of 2026-11-03). Overlap per
  capability, candidate alternatives and capability co-occurrence come from
  E05/E06 unchanged. `run.py web-export` writes the page's JSON and CSV.
- **Published at** `/research/what-it-costs-to-show-an-agent-its-tools`:
  five findings (all tools cost 15.9× the task's own tools; 82.8% of
  definition tokens are re-sends; the top-10 shortlist includes 28.7% of the
  needed tools; every needed capability has at least 131 providers; 249
  capability combinations), cost chart and per-model table, recall chart,
  overlap and co-occurrence tables, planned measurements, method and limits,
  reproduction. Downloads: CSV, JSON and a link to the code.
- **Status: modelled, not measured.** No model, MCP server or tool was run.
  The page says so in its findings, charts and limits: o200k_base stands in
  for Claude's tokenizers, 67 of 220 tools are counted by name only, and the
  prompt, tool results, output, thinking and prompt caching are excluded.
  Data class: controlled experiment (offline).
- **Restricted sources:** the public JSON/CSV and every E12 result file were
  scanned against all restricted descriptions and ATE prompts: no matches.
- **Integrity checks:** the schema rejects data that doesn't reconcile
  (cost = mean tokens × price for every model, ratios against the task's own
  tools, every mean and recall inside its interval, complete coverage at most
  recall, definition tiers summing to the inventory, co-occurrence lift and
  marginals); a lab test checks the same on the Python side, and that per-task
  tokens equal tokens per request × turns.
- **Fixed while publishing:** the re-send share rendered as 82.9% because
  the export rounded to 4 decimals before the page rounded again (now 6);
  the token bars were cramped at 360 px (labels now stack above the bars on
  small screens); a price header read "$0.1".
- **Tests:** lab `pytest` 22 passed (new `test_e12_exposure_cost_reconciles`);
  web research unit tests 20 passed (4 files, including the new
  `tool-exposure-cost-report.test.ts`); tsc, eslint and prettier clean;
  `pnpm build` passes with the note statically rendered; full Playwright suite
  with the test database and a dummy Mixpanel token: 448 passed, 8 skipped,
  including axe scans of the note in both themes. Browser check of the note,
  the companion report, the research index and the homepage at 1440, 768 and
  360 px: no horizontal overflow, no console errors, no NaN or render digests.


### Research: "How an AI agent chooses between look-alike tools" (2026-12-16)

- **Source:** lab experiments E08–E10, run once on Claude Haiku 5.5 (effort
  low) by the owner-approved GitHub Actions workflow `lab-inference.yml`
  (run 49896719579, code 2f1262b, results 32cd61e, $1.50 cap). 50 held-out
  MCP-Atlas tasks × 24 conditions = 1,200 first-tool-call requests; all
  succeeded, no errors or retries. `run.py infer-analyze` re-scored the
  committed responses byte-identically; `run.py web-export` writes the page's
  JSON and CSV (export commit 13e76f0).
- **Published at** `/research/how-an-ai-agent-chooses-between-look-alike-tools`:
  five findings (look-alike tools cost 30–38 points, 96% → 60% at 5 tools;
  50 unrelated tools 74%; search shortlists 16–20% against 50% for the task's
  own tools, because the expected tool reached the list in 20–30% of tasks;
  all 220 tools 36%, not significant after Holm correction; trimmed
  definitions 58% with 33% fewer tokens), a dumbbell chart (E08), a bar chart
  with intervals and a cost table (E10), the wording-effects table (E09),
  measured tokens and cost, every paired test, method and limits, and
  reproduction. Downloads: CSV, JSON, the code and the workflow run.
- **Data class:** controlled experiment (measured). No tool was executed:
  "correct" means the first call names the reference solution's first tool.
- **Cost correction:** the lab priced every request at Haiku's standard rate,
  but all 50 all-tools requests were above its 100K-token prompt line. The
  lab now prices per request turn with the long-prompt rate; recorded spend is
  $1.3958 ($1.1209 at the standard rate only), under the $1.50 cap. Raw
  observations are unchanged. The provider's invoice is authoritative.
- **Updated alongside:** the E12 note's "What we measure next" now reports
  the measured tokenizer ratio (1.74×), the 101,769-token all-tools request,
  caching and selection results, with a link; the companion report's model
  selection section and findings footnote link to the note instead of saying
  the runs haven't happened. Both carry the new updated date.
- **Integrity checks (unit tests):** the schema rejects data that doesn't
  reconcile (requests and stop reasons, spend within budget and above the
  standard-rate spend, rates inside intervals, exact ≤ correct ≤ any reference,
  correct counts equal correct-when-shown counts, tests' means, differences,
  intervals, Holm ≥ raw p and discordant pairs, E09 effects); the public JSON
  equals the page's data and the CSV agrees with it (quoted fields parsed).
  Lab: `test_long_prompt_rate_applies_per_request_turn`,
  `test_selection_export_reconciles`.
- **Fixed while publishing:** the CSV test split quoted E09 condition ids on
  their commas; "+1 points"; a repeated label in the wording table; the E10
  table was too wide at 1440 px; the E12 cross-reference said "the same 50
  tasks" where E12 used 400.
- **Tests:** lab `pytest` 24 passed; web research unit tests 35 passed
  (7 files); tsc, eslint and prettier clean; `pnpm build` passes with the note
  statically rendered; full Playwright suite with the test database: 439
  passed, 26 skipped (the Mixpanel tests skip without a build-time token;
  this change doesn't touch Mixpanel), including axe scans of the new note in
  both themes. Browser check of the new note, the E12 note, the companion
  report, the research index and the homepage at 1440, 768 and 360 px: no
  horizontal overflow, no console errors, no NaN or render digests.
