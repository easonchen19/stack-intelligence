# Release Checklist and Implementation Status

Last updated: 2026-12-13 (Step 2).

## Build plan

The playbook's 12 prompts, re-sequenced so the **Public Research launch
(Release 01)** can ship before work that depends on paid vendor credentials or
a live gateway.

| Step | Playbook prompt | Scope | Release | Status |
| --- | --- | --- | --- | --- |
| 1 | 00 | Foundation: monorepo, contracts, agent context, docs, test pipeline | 01 | ✅ Done |
| 2 | 01 | Design system, app shell, component preview route | 01 | ✅ Done |
| 3 | 02 | Production homepage | 01 | ⏳ Next |
| 4 | 03 | Real catalog ingestion (Official MCP Registry) + MCP/tool explorer; Postgres | 01 | Planned |
| 5 | 06 | Stack Builder: deterministic, catalog-grounded recommendations | 01 | Planned |
| 6 | 09 + 05 (public shell) | Research center, methodology, publishers, early access, analytics, SEO, benchmark pages in "research in progress" state | 01 | Planned |
| 7 | 10 + 11 (public scope) | QA, security review, `PUBLIC_RESEARCH_READY` gate, deploy | 01 | Planned |
| 8 | 04 | Stack Lab v0.1 (Python): needs model and vendor API keys, budget approval | 02 | Planned |
| 9 | 05 | Benchmark platform on real Stack Lab results | 02 | Planned |
| 10 | 07 | MCP gateway (Python) + integration flow, private beta | 03 | Planned |
| 11 | 08 | Workspace, execution analytics, outcome API | 03 | Planned |
| 12 | 10 + 11 (full) | Full QA, `LIVE_GATEWAY_READY` gate, production launch | 03 | Planned |

**Why this order:** the playbook's own launch strategy ships Research before
Benchmarks and the Gateway. The homepage's primary CTA ("Find my stack") needs
a working Stack Builder at launch, so the builder moves ahead of Stack Lab.
Stack Lab and the gateway depend on paid credentials and approvals, so they no
longer block the public launch.

## Implementation status

| Area | Status | Notes |
| --- | --- | --- |
| Monorepo (pnpm workspaces) | ✅ Built | `apps/web`, `packages/contracts` |
| Data contracts (zod + JSON Schema) | ✅ Built | 16 schemas exported; 15 rule tests |
| Feature availability registry | ✅ Built | Only `home` is live |
| Agent context (AGENTS.md, CLAUDE.md, docs/) | ✅ Built | |
| Unit tests (Vitest) | ✅ Built | contracts + web, incl. WCAG token-contrast guard |
| Browser tests (Playwright) | ✅ Built | desktop 1440 / tablet 768 / mobile 360, incl. axe-core WCAG 2.1 AA scans |
| CI workflow (GitHub Actions) | 🟡 Pushed, result not observed | Runs on push to `main`; status not visible from the dev container (no `gh` auth) |
| Design system & shell | ✅ Built | Tokens (dark + light), primitives, shell, domain components, charts. See DESIGN_SYSTEM.md |
| Vercel deployments | ✅ Live (protected) | Every push to `main` deploys; viewable only when logged in to Vercel |
| Component preview route | ✅ Built | `/dev/components`, gated by `SI_INTERNAL_ROUTES=1` (404 otherwise), noindex |
| Homepage | 🟡 Placeholder only | Static placeholder inside the real shell; Step 3 |
| Catalog / Explorer | ❌ Not started | Registry API verified reachable (HTTP 200) on 2026-12-13 |
| Database | ❌ Not started | Step 4 |
| Stack Builder | ❌ Not started | |
| Research / Publishers / Forms | ❌ Not started | |
| Benchmarks | ❌ Not started | No experimental data exists yet |
| Stack Lab | ❌ Not started | |
| Gateway | ❌ Not started | |
| Workspace / analytics | ❌ Not started | |

## External dependencies (user-owned)

| Dependency | Needed by | Status |
| --- | --- | --- |
| GitHub repository (remote) | CI, persistence of work | ✅ `easonchen19/stack-intelligence` |
| Managed PostgreSQL | Step 4+ in production | Not provisioned (local Postgres/Docker for dev) |
| Email / persistence for signups | Step 6 | Not chosen |
| LLM API key (intent decomposition) | Step 5 (optional; deterministic fallback exists) | Not provided |
| Vendor API keys (Exa, Tavily, Firecrawl, Brave) | Step 8 | Not provided |
| Model API keys for Stack Lab | Step 8 | Not provided |
| Frontend hosting (Vercel) | Previews now; launch at Step 7 | ✅ Project `stack-intelligence` (team "eason-9892's projects"), Git-linked to `main`, root `apps/web`, Node 22.x. **All `*.vercel.app` deployments require Vercel login** (`all_except_custom_domains`). |
| Gateway hosting (Railway / Render / Fly.io) | Step 10 | Not provisioned |
| Domain | Step 7 | Not registered |

## Release gates

### `PUBLIC_RESEARCH_READY`: ❌ Not passed

- [ ] Public routes implemented and responsive (360 → 1440)
- [ ] Real, source-attributed catalog data (no fabricated records)
- [ ] Functional stack recommendation experience
- [ ] Research publications and methodology are real
- [ ] Early-access and publisher forms persist to a real destination
- [ ] Security review (headers, validation, rate limits, SSRF, secrets)
- [ ] SEO: metadata, canonical URLs, OG images, sitemap, robots
- [ ] Accessibility checks and keyboard testing (automated baseline in place: axe AA + keyboard e2e; full audit pending)
- [ ] Production frontend build verified, and deployment verified at a public URL
- [ ] Remove the pre-launch `SI_INTERNAL_ROUTES=1` Vercel env var (production target) so `/dev/*` returns 404 publicly
- [ ] Decide deployment protection for launch (custom domain public; `*.vercel.app` stays protected)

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
