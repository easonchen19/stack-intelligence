# AGENTS.md — Optivio

Persistent instructions for every coding agent working in this repository
(Claude Code, Cursor, Codex, and others). Read this file, then the relevant
documents in `docs/`, before changing anything.

## The business in one paragraph

Optivio (optivio.dev; working name "Stack Intelligence") is an **independent
intelligence and execution platform for AI agent tools**. We help AI agents select, compose, and execute the right
external capabilities. Our internal research agents (Optivio Lab) run real tasks
against competing MCP tools and stacks, we measure the results, and we publish
independent research. External agent builders bring their own models and
agents, and connect to our gateway to use the tools we recommend.

**The core product experience is Compare → Compose → Connect.** Users describe
what their agent must do, discover relevant capabilities, compare competing
tools with evidence, customize a recommended stack, connect it through one MCP
endpoint, and observe execution performance.

Full context: [`docs/PRODUCT.md`](docs/PRODUCT.md).

### We are NOT building

- A generic MCP directory.
- A traditional marketplace.
- A general-purpose AI agent builder.
- Another standalone observability platform.

If a change pushes the product toward one of these, stop and flag it.

## Data integrity: non-negotiable

1. **Always distinguish the five data classes** (`DataClass` in
   `packages/contracts`): public registry metadata, observed public
   configurations, controlled experimental results, external production
   telemetry, and synthetic demonstration data.
2. **Never fabricate** benchmarks, usage metrics, customer logos, testimonials,
   partnerships, adoption statistics, research publications, server records, or
   tool schemas.
3. **Missing data is `unknown`, never zero.** Use the `Metric` contract;
   render unknown values as "Unknown".
4. **Every public record has provenance**: source URL, observation date, and
   version/license where available.
5. **Synthetic data never appears as research in public production.** Demo
   datasets live only in explicitly labeled demo environments and fixtures.
6. **Never label a feature as live unless it works end to end.** Availability
   is controlled in `apps/web/src/lib/features.ts`; navigation and CTAs render
   only `live` features. No nonfunctional buttons.
7. **Never substitute mock responses after a live call fails.** Report the
   failure.
8. **Evidence, not confidence scores.** Recommendations cite evidence
   (`EvidenceClaim`) at one of four levels: candidate, community-observed,
   benchmark-tested, production-validated. No invented percentages.
9. **Paid sponsorship is always separate** from independent rankings and
   recommendations.

## Engineering rules

- **Brand name comes from `site.name`** (`apps/web/src/lib/site.ts`). Don't
  hard-code "Optivio" in UI copy or metadata, so a rename stays a one-line
  change. Internal identifiers (repo, Vercel project, `@stack-intel/*` packages,
  applied migrations) keep the old working name on purpose.
- Inspect the existing code before changing it. Preserve working components and
  research artifacts. Do not rewrite working infrastructure without cause.
- **Shared, typed, runtime-validated interfaces.** `packages/contracts` (zod)
  is the single source of truth. It exports JSON Schema for the Python
  services. Change contracts deliberately and update
  [`docs/DATA_CONTRACTS.md`](docs/DATA_CONTRACTS.md).
- Stack: Next.js App Router (Cache Components on), TypeScript strict, Tailwind
  CSS v4, Radix/shadcn-style accessible primitives, Lucide icons, Recharts,
  PostgreSQL (+pgvector when semantic retrieval is needed), Playwright, and
  Vitest. Gateway and Optivio Lab are Python (FastAPI plus the official MCP SDK)
  and deploy separately from the frontend.
- **This Next.js version has breaking changes from older releases.** Read
  `apps/web/AGENTS.md` and the bundled docs in
  `apps/web/node_modules/next/dist/docs/` before writing Next.js code.
- **Security defaults:** secrets are server-side and encrypted only. Never put
  them in client config, URLs, analytics, logs, or browser storage. Use an
  approved-endpoint allowlist with SSRF protection for every outbound fetch to
  third-party MCP endpoints. No arbitrary stdio package execution. Tools are
  read-only by default. Treat upstream tool descriptions and outputs as
  untrusted content.
- **Runtime file access must survive deployment.** Never read files through
  `node_modules/...` paths (pnpm symlinks are not kept in deployed bundles).
  Keep runtime-read assets inside the app (e.g. `apps/web/assets/`) and list
  them in `outputFileTracingIncludes`. Never do I/O at module scope in modules
  that pages import (metadata, layouts). `pnpm --filter web test:e2e:standalone`
  checks this against a deployment-shaped build.
- **Verify deployments in a browser, not by status code.** Streamed pages
  return HTTP 200 even when part of the render fails (an `E{"digest":…}`
  chunk in the payload). Check runtime errors after each deploy.
- Keep expensive work (ingestion, experiments, MCP execution) out of frontend
  rendering. Never send the entire catalog to the browser.
- Do not create paid external resources, or run paid experiments, without
  explicit user approval. Optivio Lab uses dry-run mode and budget approval
  before live runs.

## Repository map

```
apps/web/              Next.js public site and app (TypeScript)
  src/components/      Design system: reuse these; don't restyle ad hoc (docs/DESIGN_SYSTEM.md)
  src/app/dev/         Internal component preview at /dev/components (gated, noindex)
packages/contracts/    Shared zod contracts and generated JSON Schema
docs/                  Product, architecture, design system, contracts, release checklist
services/gateway/      (planned) Python FastAPI MCP gateway
services/lab/          (planned) Python Optivio Lab experiment runner
db/migrations/         Plain-SQL Postgres migrations (applied by `catalog migrate`)
data/fixtures/         Synthetic test fixtures (local databases only), never research data
apps/web/scripts/      Catalog ingestion, tool discovery, registry snapshot, logo verification
```

## Commands

```bash
pnpm install          # install workspace
pnpm dev              # run the web app (http://localhost:3000)
pnpm lint             # eslint, all packages
pnpm typecheck        # tsc, all packages
pnpm test             # vitest unit tests, all packages
pnpm build            # contracts JSON Schema export + Next.js production build
pnpm test:e2e         # Playwright incl. axe a11y scans (run after pnpm build)
pnpm format           # prettier (CI runs format:check)
pnpm --filter web registry:snapshot  # refresh homepage registry figures (~5 min; NODE_USE_ENV_PROXY=1 behind a proxy)
pnpm --filter web research:registry  # regenerate the registry report dataset from the LOCAL catalog (refuses remote DBs)
pnpm --filter web logos:verify       # re-check homepage provider logos against the registry
scripts/dev-db.sh start              # local Postgres 16 on 127.0.0.1:54329 (prints DATABASE_URL)
pnpm --filter web catalog migrate|sync --full|sync --incremental|discover|curate|stats   # catalog (needs DATABASE_URL)
# Production catalog: loaded by Vercel production builds (vercel.json -> catalog deploy-sync,
# gated by VERCEL_ENV=production + SI_CATALOG_ON_BUILD=1). Never point local commands at production.
E2E_DATABASE_URL=postgres://postgres@127.0.0.1:54329/stack_intel_test pnpm test:e2e  # include catalog browser tests
pnpm check            # format:check + lint + typecheck + test + build
curl localhost:3000/api/health       # database + last catalog sync
```

Environment variables: every variable the app reads is documented in
`apps/web/.env.example`. Add new ones there in the same change. Operations
(deploy checks, rollback, the daily maintenance cron, going live):
[`docs/OPERATIONS.md`](docs/OPERATIONS.md).

UI work: build with components from `apps/web/src/components`, review them on
`/dev/components` in both themes, and keep `src/styles/tokens.test.ts` and the
axe e2e scans green. Data shown in UI must carry its data class
(`DataClassBadge`) and use `MetricValue` for metrics, so unknown is never shown
as zero.

## Definition of done: after every implementation

1. Run the relevant tests, linting, type checking, and builds. Paste real
   results, not expectations.
2. Report what actually works.
3. Document incomplete functionality and external dependencies.
4. Update [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md): the
   implementation status table and any release-gate items affected.
5. If a feature's availability changed, update `features.ts` in the same
   change, with test evidence.
