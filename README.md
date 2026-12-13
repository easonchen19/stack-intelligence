# Stack Intelligence

Independent intelligence and execution platform for AI agent tools.
**Compare → Compose → Connect.**

> "Stack Intelligence" is a working brand name.

## Quick start

Requires Node 22+ and pnpm 10.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm check        # lint + typecheck + unit tests + production build
pnpm test:e2e     # browser tests (after pnpm build)
```

## Repository

| Path | What |
| --- | --- |
| `apps/web` | Next.js public site and app |
| `packages/contracts` | Shared zod data contracts and exported JSON Schema |
| `docs/` | Product, architecture, design system, data contracts, release checklist |

## Read before contributing

- [`AGENTS.md`](AGENTS.md): product and engineering rules for humans and coding agents
- [`docs/PRODUCT.md`](docs/PRODUCT.md): what we are building and why
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): system design and decisions
- [`docs/DATA_CONTRACTS.md`](docs/DATA_CONTRACTS.md): data classes, provenance, evidence, metrics
- [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md): build plan, status, release gates
