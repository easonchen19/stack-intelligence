# Data Contracts

Source of truth: [`packages/contracts/src`](../packages/contracts/src) (zod).
Generated JSON Schema: [`packages/contracts/json-schema`](../packages/contracts/json-schema)
(draft 2020-12, for the Python services). Contract version: **0.1.0**.

```bash
pnpm --filter @stack-intel/contracts test           # contract rule tests
pnpm --filter @stack-intel/contracts build          # regenerate JSON Schema
pnpm --filter @stack-intel/contracts schemas:check  # fail if JSON Schema is stale
```

> JSON Schema cannot express cross-field refinements, marked **(R)** below.
> Python services must re-implement them and test them.

## 1. Data classes and provenance (`provenance.ts`)

Every record is classified. The five classes the product must always
distinguish:

| `DataClass` | Meaning | Source kinds | Publicly publishable |
| --- | --- | --- | --- |
| `registry_metadata` | Public registry metadata | `official_mcp_registry`, `automatelab_catalog` | Yes, with attribution |
| `observed_public_config` | Public configs, provider docs, authorized `tools/list` | `public_configuration`, `provider_documentation`, `tools_list_discovery` | Yes, with attribution |
| `controlled_experiment` | Stack Lab results | `stack_lab` | Yes, subject to sample-size gates |
| `external_production_telemetry` | Customer gateway telemetry | `gateway_telemetry` | Only aggregated and anonymized, never per-customer |
| `synthetic_demo` | Demo and test data | `test_fixture` | **Never** |

**`Observation`**: `{ sourceKind, sourceUrl (HTTPS), observedAt (ISO
datetime), sourceVersion?, license?, contentHash? }`.
**`Provenance`**: at least one `Observation`. `isPublishable(provenance)`
returns false if any observation is synthetic.

## 2. Metrics (`measurement.ts`)

`Metric` is either:

- `{ status: "measured", value, unit, sampleSize ≥ 1, ci95? }`, or
- `{ status: "unknown", reason, note? }`, where the reason is one of
  `not_measured`, `not_reported_by_provider`, `insufficient_sample`,
  `excluded`, or `not_applicable`.

Missing data is **never zero**. `formatMetric` renders unknown as "Unknown".
**(R)** ratios must lie in [0, 1], non-negative units must be ≥ 0, and the
value must lie inside `ci95`.

## 3. Evidence (`evidence.ts`)

`EvidenceLevel`: `candidate` < `community_observed` < `benchmark_tested` <
`production_validated`.

`EvidenceClaim` = `{ level, statement, refs[] }`. **(R)** a claim must cite a
reference of the kind its level requires:

| Level | Required `EvidenceRef.kind` |
| --- | --- |
| candidate | `capability_mapping` |
| community_observed | `public_configuration` |
| benchmark_tested | `experiment` |
| production_validated | `production_telemetry` (aggregated workspace count, time window) |

There are deliberately no numeric confidence fields.

## 4. Catalog (`catalog.ts`)

Aligned with the Official MCP Registry `server.json` schema (2025-12-11).
**The registry describes servers, not tools.** Tool records come from
authorized `tools/list` discovery or other attributed catalogs.

| Entity | Key fields |
| --- | --- |
| `Publisher` | id, slug, name, namespace (e.g. `io.github.org`), websiteUrl?, provenance |
| `McpServer` | id, slug, registryName, title, description, publisherId, latestVersion, remotes[] (`streamable_http`/`sse`, HTTPS url, requiresHeaders), packages[] (registry, identifier, version, transport), auth (`none`/`api_key`/`oauth`/`unknown`), license?, status, provenance |
| `ServerVersion` | serverId, version, publishedAt?, isLatest, status, provenance |
| `McpTool` | id, slug, serverId, serverVersion, name (verbatim), description, inputSchema (root `type: "object"`), outputSchema?, annotations? (untrusted hints), capabilityIds[], provenance |
| `Capability` | id, slug, name, description, category |
| `ToolRelationship` | fromToolId, toToolId, kind (`alternative`/`complementary`), basis (`capability_overlap`/`observed_composition`/`controlled_experiment`) |

Functional similarity (`alternative`) does not imply interchangeability.

## 5. Stack manifest (`stack.ts`)

`StackManifest` (v1): `{ manifestVersion: 1, id (stk_…), revision, name,
objective?, servers[{ serverId, serverVersion?, toolSelection, selectedTools[],
covers[], credentialRef? }], permissions { allowWriteTools }, coverage? {
required[], optional[], uncovered[] }, evidence[], generatedBy? { engine,
decomposition: rules|llm }, createdAt, updatedAt }`.

- `toolSelection`: `explicit` (tools were observed; **(R)** at least one
  selected) or `pending_discovery` (tools not observed yet; **(R)** none
  selected, and nothing is exposed until they are listed and chosen).
- `covers`: the requested capabilities this server covers in the stack.

- `credentialRef` must be an opaque `cred_…` id, never a secret.
- **(R)** no duplicate servers or tools. The whole manifest is scanned for
  secret-like values and rejected if any are found.
- Each saved change creates a new `revision`. The gateway serves an exact
  revision.

## 6. Experiments (`experiment.ts`)

| Entity | Notes |
| --- | --- |
| `DataOrigin` | `internal_benchmark` · `external_test` · `customer_production`. Required on every execution record. |
| `ModelRef` | provider, model, and an explicit pinned **version** |
| `RunRecord` | One task × stack × model run: presented tools, tool calls (duration, status, retries, bytes), status, outcome, quality/latency/cost/tokens as `Metric`, evaluator version. **(R)** excluded runs need a reason; controlled experiments must originate from `internal_benchmark`. |
| `BenchmarkAggregate` | Per experiment × stack × model: run counts, completion rate, tool-call success rate, quality, P50/P95 latency, cost per completed and per successful task, retry rate. **(R)** included + excluded = total; metric sample size ≤ included runs. |

Publication gates (`publicationStatus`):

| Condition | Status |
| --- | --- |
| `dataClass` is not `controlled_experiment` | `not_publishable` |
| fewer than `MIN_RUNS_FOR_PUBLICATION` (10) included runs | `not_publishable` |
| fewer than `MIN_RUNS_FOR_RANKING` (30) included runs | `publishable_without_ranking` (show results with uncertainty; no ranking language) |
| otherwise | `publishable` |

These thresholds are initial and get revisited when Stack Lab produces real
variance data.

## 7. Outcomes (`outcome.ts`)

`TaskOutcomeReport`: idempotencyKey (dedup), taskId, traceId, taskType?,
outcome (`successful`/`partial`/`failed`/`unknown`), evaluationSource,
qualityScore?, evaluatorVersion?, feedback?, origin, reportedAt. Successful MCP
calls alone never imply task success.

## 8. Growth analytics (`analytics.ts`)

Allowed events: `research_viewed`, `benchmark_compared`, `intent_submitted`,
`recommendation_generated`, `stack_customized`, `integration_started`,
`integration_verified`, `first_execution_completed`, `workspace_returned`,
`outcome_reported`, `publisher_inquiry_submitted`.

The event shape is strict: name, occurredAt, `anon_…` id, path (no query or
fragment), optional UTM campaign, and flat primitive props. **(R)** prop keys
containing `prompt`, `objective`, `query`, `arguments`, `email`, `token`,
`secret`, and similar words are rejected, as are secret-like values anywhere.

## 9. Lead capture (`leads.ts`)

- `EarlyAccessSignup`: email, role?, useCase? (≤500 chars, never sent to
  analytics), interests[].
- `PublisherInquiry`: company, email, serverUrl (HTTPS), capabilities[1..10],
  objective, message?.

## 10. Registry snapshot (web content, `apps/web/src/content/registry-snapshot-schema.ts`)

Aggregate figures shown on public pages before full ingestion exists.

- Produced by `pnpm --filter web registry:snapshot`. That reads the Official
  MCP Registry (`/v0/servers?version=latest`, all pages) from one fixed host,
  sequentially, with backoff and validation, and refuses to write a partial
  snapshot.
- Fields: `source` (kind `official_mcp_registry`, HTTPS URL), `observedAt`,
  `pagesFetched`, `totals` (latest entries, active, deprecated, with remote,
  package-only, remote+package, remotes declaring required headers,
  namespaces), `packagesByRegistry`, and `tracked` (the official servers of the
  pilot providers: version, status, remote and package counts, repository).
- The committed JSON is parsed with zod at import, so an invalid snapshot fails
  the build. Unit tests check internal consistency.
- Data class: `registry_metadata`. Every figure on a page is shown with its
  source and observation date.

## 11. Catalog database (`db/migrations/`)

The database mirrors the catalog contracts with provenance on every row.
Migrations are forward-only and checksummed (`0001_catalog.sql`,
`0002_search_ignores_namespace_scheme.sql`, `0003_stacks.sql`); production
applies them during the production build (`catalog deploy-sync`).

| Table | Purpose |
| --- | --- |
| `catalog_sources` | Where records come from, each with its `data_class` (`registry_metadata`, `observed_public_config`, `synthetic_demo` for fixtures) |
| `ingestion_runs` | One row per sync/discovery/fixture run: mode, status, counts, error, parameters |
| `publishers` | Registry namespace and how it was verified (`domain` or `github`) |
| `servers` | Latest registry version per server: identity, remotes, packages, transports, declared credentials, completeness (0–5), status, registry timestamps, first/last observed, source URL, content hash. Search columns (`search`, `search_name`) are derived from title, name and description, with the `io.github.` verification scheme removed from the name so it never counts as a match |
| `tools` | Tools observed via `tools/list`: verbatim name, schemas, annotations (untrusted hints), server version, negotiated protocol version, endpoint, discovery time, content hash |
| `capabilities`, `server_capabilities`, `tool_capabilities` | Normalized roles and mappings, each with `method` (`keyword`/`curated`) and evidence. Reviewed server mappings (`CURATED_SERVER_CAPABILITIES`) replace keyword rows for those servers on every sync (`catalog curate`) |
| `stacks`, `stack_revisions` | Saved stacks: the validated manifest (jsonb), the builder query that produced it, the SHA-256 of the edit token (never the token), and every revision |
| `rate_limits` | Fixed-window counters per bucket and hashed client key (`SI_HASH_SALT`); no addresses stored; rows older than a day are pruned |

Rules: registry metadata and observed tools are separate sources; synthetic
fixtures load only into local databases; values that weren't observed are
`null`, never zero.

## Change policy

1. Change the zod schema and add or adjust tests.
2. Regenerate JSON Schema (`pnpm --filter @stack-intel/contracts build`).
3. Update this document and bump `CONTRACTS_VERSION` for breaking changes.
4. Update the Python mirrors once those services exist.
