# Architecture

Status legend: **[built]** exists and is tested · **[planned]** designed, not yet implemented.

## System overview

```
                 ┌──────────────────────────────────────────────┐
  Browser ──────▶│ apps/web — Next.js (App Router, RSC)         │ [built: design system + shell]
                 │  Public pages · Explore · Builder · Research │
                 │  Route handlers: /api/recommendations, ...   │ [planned]
                 └───────────────┬──────────────────────────────┘
                                 │ server-side queries only
                 ┌───────────────▼──────────────────────────────┐
                 │ PostgreSQL (+pgvector)                       │ [planned, Step 4]
                 │ servers · tools · capabilities · provenance  │
                 │ stacks · signups · traces · outcomes         │
                 └───────▲───────────────────────▲──────────────┘
                         │                       │
     ┌───────────────────┴───────┐   ┌───────────┴──────────────────┐
     │ Ingestion jobs (TS)       │   │ services/lab — Stack Lab (Py) │ [planned]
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
| `services/lab` | Python | Stack Lab experiment runner and evaluator | planned (Step 8) |
| `data/` | — | Versioned source snapshots (real) and fixtures (synthetic), kept separate | planned (Step 4) |

## Decisions

### ADR-001: pnpm monorepo with a TypeScript frontend and Python services

The public product and app are Next.js + TypeScript. The gateway and Stack Lab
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
Catalog queries run server-side with indexes. The browser never receives the
whole catalog. Local development uses Docker (`pgvector/pgvector` image) or a
local Postgres. Production uses a managed Postgres that the user provisions and
approves.

### ADR-005: The gateway is a separate, persistent backend (introduced in Step 10)

The gateway is both an MCP server (to customer agents) and an MCP client (to
upstream servers). It needs long-lived connections, Streamable HTTP, and secret
handling, so it runs on a persistent backend (Railway, Render, Fly.io, or
similar), not inside frontend rendering. Routing of namespaced tools is
deterministic: no LLM in the routing path. The MCP specification has evolved
(including HTTP routing and authorization changes in 2026). Compatibility with
each advertised client is verified, not assumed.

### ADR-006: Deterministic, evidence-grounded recommendations (introduced in Step 5)

Recommendations come from a deterministic pipeline: intent decomposition (LLM,
validated, with a labeled deterministic fallback), catalog retrieval, hard
eligibility filters, weighted set-cover composition, and evidence-aware
ranking. The LLM never invents tools, and unknown measurements stay unknown.

## Frontend structure (`apps/web/src`)

```
app/                    Routes. Root layout = skip link + SiteHeader + <main id="main"> + SiteFooter
  page.tsx              Homepage (static)   builder/  interim Stack Builder (objective handoff)
  opengraph-image.tsx   Social image, prerendered with Geist fonts and registry figures
  dev/components/       Internal component preview (gated, noindex, fictional fixtures only)
components/
  ui/                   Primitives (Button, Badge, Card, form controls, Tabs, Dialog/Drawer, Tooltip, Table)
  layout/ brand/        Shell: header, mobile nav, theme toggle, footer, page header, breadcrumbs, logo
  catalog/ evidence/    Domain: provider identity, tool/stack cards, evidence and data-class badges
  data/ states/ code/   Metrics (Metric contract), empty/error/unavailable/loading states, code + copy
  charts/               ChartFrame + Recharts islands + zero-JS HTML charts
content/                Typed page content + registry snapshot (JSON validated at import)
  components/home/      Homepage sections (intent form, figures, flow diagram, pilot study, ...)
lib/                    features (availability registry), theme, internal-routes gate, site URL, format, cn
../scripts/             registry-snapshot.ts in apps/web/scripts (Official MCP Registry aggregate read)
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
