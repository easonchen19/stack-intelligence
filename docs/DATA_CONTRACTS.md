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
| `controlled_experiment` | Optivio Lab results | `stack_lab` | Yes, subject to sample-size gates |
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

These thresholds are initial and get revisited when Optivio Lab produces real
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
`outcome_reported`, `publisher_inquiry_submitted`, `signup_submitted` (added in
Step 6 for the early-access and research-update forms).

The event shape is strict: name, occurredAt, `anon_…` id, path (no query or
fragment), optional UTM campaign, and flat primitive props. **(R)** prop keys
containing `prompt`, `objective`, `query`, `arguments`, `email`, `token`,
`secret`, and similar words are rejected, as are secret-like values anywhere.

**Collection (web, Step 6).** The browser sends events to our own
`POST /api/events` (`apps/web/src/server/growth/events.ts`); no cookies and no
third parties.

- Only seven events may come from a browser: `research_viewed`,
  `benchmark_compared`, `intent_submitted`, `recommendation_generated`,
  `stack_customized`, `publisher_inquiry_submitted`, `signup_submitted`. The
  gateway and workspace events are server-side only (Steps 10–11).
- The request body is strict. The server builds the `GrowthEvent`, so it is
  validated by the contract above.
- The anonymous id is `anon_` + a salted SHA-256 of (UTC day, address, user
  agent), so it rotates daily. Addresses are never stored.
- Same-origin requests only. Do Not Track and Global Privacy Control mean
  nothing is stored (204).
- Bodies are limited to 2 KB, with 120 events per minute per client.
- Paths are stored without query strings, referrers as host only, and campaign
  values only as `utm_source`/`utm_medium`/`utm_campaign` (≤100 chars, never
  email-like).
- Builder props are counts and flags only (`source`, `servers`,
  `required_total`, `required_covered`, `changes`, `engine`), never objective
  text or server names.

### Product analytics: Mixpanel tracking plan (web, 2026-12-15)

A second, opt-in channel next to the first-party events above. Code:
`apps/web/src/lib/mixpanel.ts` (runtime), `src/lib/mixpanel-events.ts` and
`src/builder/mixpanel.ts` (property builders, unit-tested),
`src/components/analytics/mixpanel.tsx` (consent banner, privacy control,
event components). Browser tests: `e2e/mixpanel.spec.ts`.

- **Consent first.** Nothing is loaded, stored or sent until the visitor
  clicks "Allow" (choice in `localStorage.optivio_analytics_consent`). Events
  raised before the choice wait in memory (max 20) and are dropped on
  "Decline". Do Not Track / Global Privacy Control: never asked, nothing sent.
  Withdrawing on `/privacy#product-analytics` stops replay and tracking and
  deletes Mixpanel's stored data.
- **US data residency** (`api-js.mixpanel.com`), localStorage persistence (no
  cookies), no autocapture, no automatic page views, no identify call (no
  email is ever a user id). `$referrer`/`$initial_referrer` are dropped;
  `$current_url` is redacted like Vercel Analytics (`analytics-redact.ts`).
- **Session Replay** for every consenting visitor (the user's
  `record_sessions_percent: 100`, implemented as explicit start/stop): all
  text and inputs masked, images/video/audio blocked, no console, network or
  canvas capture. Never in `/builder` or `/stacks/*` (their addresses carry
  the objective) or on pages with query keys other than `utm_*` (search).
- Every property below is computed from real data. A property with no source
  of truth is **omitted**, never sent as "unknown", "", null, 0 or -1. Every
  event also carries `timestamp_utc` (ISO 8601, UTC, seconds).

| Event | Fires | Properties sent | Not sent (no source of truth) |
| --- | --- | --- | --- |
| `landing_viewed` | Each homepage view | `source` (utm_source, else a known referring site, else `referral`/`direct`), `campaign` (utm_campaign, when present), `visitor_type` (`new`/`returning`, from a first-seen date stored after consent) | — |
| `early_access_requested` | Successful `/early-access` signup | `email_domain` (domain only), `role` (the form's value: `agent_builder`, `ai_engineer`, `founder`, `mcp_publisher`, `devrel`, `other`; omitted if not chosen) | `company_size_band` (the form doesn't ask, by owner decision) |
| `early_access_granted` | **Not implemented** | — | No access-granting system exists yet (gateway beta, Step 10) |
| `agent_job_started` | Builder, first view of an objective (no customizations yet) | `job_template` (blueprint id, e.g. `company_intelligence`, or `custom`), `use_case_area` (blueprints only) | `use_case_area` for typed objectives |
| `agent_job_defined` | Same view | `capability_count_required`, `job_complexity_band` (`low` ≤2, `medium` ≤4, else `high`; omitted when 0) | — |
| `capability_matching_ran` | Every builder recommendation | `evidence_strategy` (the priority: `balanced`, `quality`, `cost`, `speed`, `simplicity`), `required_capabilities_matched_ratio` (omitted when nothing is required), `candidate_count_considered` (distinct catalog servers evaluated) | — |
| `stack_composed` | Every recommendation with at least one pick | `tools_selected_count` (servers in the stack), `evidence_level_breakdown` (distinct levels present) | — |
| `stack_exported_or_ready_for_benchmark` | Manifest download on `/stacks/[id]` | `benchmark_job_requested` (always `false`: no benchmark runs exist yet), `evidence_coverage_score` (share of evidence claims at benchmark-tested or above; omitted with no claims) | — |
| `stack_benchmark_run_started` | **Not implemented** | — | No benchmark runner yet (Optivio Lab, Step 8) |
| `stack_benchmark_completed` | **Not implemented** | — | Same |

Never sent to Mixpanel: objective text, search terms, form free text, email
addresses, server or tool names, stack ids, query strings other than `utm_*`.

## 9. Lead capture (`leads.ts`)

- `EarlyAccessSignup`: email, role?, useCase? (≤500 chars, never sent to
  analytics), interests[].
- `PublisherInquiry`: company, email, serverUrl (HTTPS), capabilities[1..10],
  objective, message?.

Stored by server actions (`apps/web/src/server/growth/`).

- Parsed with these contracts. Publisher capabilities must be taxonomy slugs,
  and URLs are at most 500 characters. **Submitted URLs are stored, never
  fetched.**
- A hidden honeypot field drops bot submissions silently.
- Rate limits: 5 signups and 3 inquiries per hour per client.
- A repeat signup merges interests into the existing row and never reveals
  whether the address was known.
- Each row records the `consent_version` of the notice shown with the form.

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

## 11. Research datasets (`apps/web/src/content/research/`)

Each publication is backed by a versioned dataset; the report's text, charts
and downloads are all computed from it.

- `mcp-registry-2026-12` (schema `registry-report-schema.ts`):
  - Produced by `pnpm --filter web research:registry` from a **local** copy of
    the catalog. The script refuses non-local databases.
  - Contents: aggregates only (totals, access, transports, ecosystems,
    namespace verification and sizes, brand-name use inside and outside the
    provider's namespace, hosting platforms by hostname suffix, version
    recency, capability keyword counts, observed tools) and the ingestion runs
    it covers.
  - zod invariants make the build fail if the tables don't add up.
  - The same bytes are served at `/research/<id>.json`, with a flat CSV at
    `/research/<id>.csv`. Unit tests check both match.
  - Data class: `registry_metadata`.

## 12. Catalog database (`db/migrations/`)

The database mirrors the catalog contracts with provenance on every row.
Migrations are forward-only and checksummed (`0001_catalog.sql`,
`0002_search_ignores_namespace_scheme.sql`, `0003_stacks.sql`, `0004_growth.sql`); production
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
| `signups` | Early-access and research-update signups: email (unique, lowercase), role, use case (≤500), interests, source path, consent version |
| `publisher_inquiries` | Publisher submissions: company, email, HTTPS server/docs URL (stored, never fetched), 1–10 capabilities, objective, message, `status` (`new` until triaged), consent version |
| `growth_events` | Funnel events as above. Rows older than 395 days are pruned. `growth_funnel_weekly` (view) gives events and visitor-days per event per week |

Rules: registry metadata and observed tools are separate sources; synthetic
fixtures load only into local databases; values that weren't observed are
`null`, never zero.

## Change policy

1. Change the zod schema and add or adjust tests.
2. Regenerate JSON Schema (`pnpm --filter @stack-intel/contracts build`).
3. Update this document and bump `CONTRACTS_VERSION` for breaking changes.
4. Update the Python mirrors once those services exist.
