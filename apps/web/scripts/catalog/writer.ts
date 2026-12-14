import type { PoolClient } from "pg";
import { query, withTransaction } from "../../src/server/db/client";
import { classifyText, serverClassificationText } from "../../src/catalog/classify";
import { CURATED_SERVER_CAPABILITIES } from "../../src/catalog/curated";
import { publisherFor, type ServerRow } from "../../src/catalog/registry";
import { CAPABILITIES } from "../../src/catalog/taxonomy";

/** Catalog writes. Every statement is parameterized; batches are transactional. */

export const SOURCES = [
  {
    id: "official_mcp_registry",
    kind: "official_mcp_registry",
    dataClass: "registry_metadata",
    name: "Official MCP Registry",
    url: "https://registry.modelcontextprotocol.io",
    notes: "Public registry metadata (server.json). Describes servers, not their tools.",
  },
  {
    id: "tools_list_discovery",
    kind: "tools_list_discovery",
    dataClass: "observed_public_config",
    name: "Authorized tools/list discovery",
    url: "https://modelcontextprotocol.io/specification",
    notes: "Tool lists observed by calling tools/list on approved public endpoints without credentials.",
  },
  {
    id: "test_fixture",
    kind: "test_fixture",
    dataClass: "synthetic_demo",
    name: "Synthetic test fixture",
    url: "https://example.com/stack-intelligence-test-fixture",
    notes: "Synthetic records for automated tests. Never loaded into shared databases.",
  },
] as const;

export type SourceId = (typeof SOURCES)[number]["id"];

export async function ensureReferenceData(): Promise<void> {
  for (const s of SOURCES) {
    await query(
      `insert into catalog_sources (id, kind, data_class, name, url, notes) values ($1, $2, $3, $4, $5, $6)
       on conflict (id) do update set kind = excluded.kind, data_class = excluded.data_class,
         name = excluded.name, url = excluded.url, notes = excluded.notes`,
      [s.id, s.kind, s.dataClass, s.name, s.url, s.notes],
    );
  }
  await query(
    `insert into capabilities (slug, name, description, category, sort_order)
     select slug, name, description, category, sort_order
     from jsonb_to_recordset($1::jsonb) as x(slug text, name text, description text, category text, sort_order int)
     on conflict (slug) do update set name = excluded.name, description = excluded.description,
       category = excluded.category, sort_order = excluded.sort_order`,
    [
      JSON.stringify(
        CAPABILITIES.map((c, i) => ({
          slug: c.slug,
          name: c.name,
          description: c.description,
          category: c.category,
          sort_order: i,
        })),
      ),
    ],
  );
  await query("delete from capabilities where not (slug = any($1::text[]))", [CAPABILITIES.map((c) => c.slug)]);
}

export async function startRun(sourceId: SourceId, mode: string, params: Record<string, unknown>): Promise<number> {
  const rows = await query<{ id: string }>(
    "insert into ingestion_runs (source_id, mode, status, params) values ($1, $2, 'running', $3) returning id",
    [sourceId, mode, JSON.stringify(params)],
  );
  return Number(rows[0].id);
}

export interface RunCounts {
  pages: number;
  seen: number;
  written: number;
  rejected: number;
}

export async function finishRun(id: number, status: "succeeded" | "failed", counts: RunCounts, error?: string) {
  await query(
    `update ingestion_runs set status = $2, finished_at = now(), pages = $3, records_seen = $4,
       records_written = $5, records_rejected = $6, error = $7 where id = $1`,
    [id, status, counts.pages, counts.seen, counts.written, counts.rejected, error?.slice(0, 2000) ?? null],
  );
}

export async function lastSuccessfulRun(sourceId: SourceId, modes: string[]): Promise<Date | null> {
  const rows = await query<{ started_at: Date }>(
    // A run capped with --max-pages is a test, not a complete sync: never a baseline.
    `select started_at from ingestion_runs where source_id = $1 and status = 'succeeded' and mode = any($2::text[])
       and not coalesce((params->>'partial')::boolean, false)
     order by started_at desc limit 1`,
    [sourceId, modes],
  );
  return rows[0]?.started_at ?? null;
}

const serverJson = (r: ServerRow) => ({
  name: r.name,
  namespace: r.namespace,
  title: r.title,
  description: r.description,
  version: r.version,
  status: r.status,
  website_url: r.websiteUrl,
  repository_url: r.repositoryUrl,
  repository_source: r.repositorySource,
  remotes: r.remotes,
  packages: r.packages,
  remote_transports: r.remoteTransports,
  package_registries: r.packageRegistries,
  has_remote: r.hasRemote,
  credentials_declared: r.credentialsDeclared,
  completeness: r.completeness,
  published_at: r.publishedAt,
  registry_updated_at: r.registryUpdatedAt,
  source_url: r.sourceUrl,
  content_hash: r.contentHash,
});

async function upsertBatch(client: PoolClient, rows: ServerRow[], sourceId: SourceId, observedAt: Date) {
  const publishers = [...new Map(rows.map((r) => [r.namespace, publisherFor(r.namespace)])).values()].map((p) => ({
    namespace: p.namespace,
    verification: p.verification,
    display_name: p.displayName,
  }));
  await client.query(
    `insert into publishers (namespace, verification, display_name, first_observed_at, last_observed_at)
     select namespace, verification, display_name, $2, $2
     from jsonb_to_recordset($1::jsonb) as x(namespace text, verification text, display_name text)
     on conflict (namespace) do update set verification = excluded.verification,
       display_name = excluded.display_name, last_observed_at = excluded.last_observed_at`,
    [JSON.stringify(publishers), observedAt],
  );
  await client.query(
    `insert into servers (name, namespace, source_id, title, description, version, status, website_url,
       repository_url, repository_source, remotes, packages, remote_transports, package_registries, has_remote,
       credentials_declared, completeness, published_at, registry_updated_at, first_observed_at,
       last_observed_at, source_url, content_hash)
     select name, namespace, $3, title, description, version, status, website_url, repository_url,
       repository_source, remotes, packages, remote_transports, package_registries, has_remote,
       credentials_declared, completeness, published_at, registry_updated_at, $2, $2, source_url, content_hash
     from jsonb_to_recordset($1::jsonb) as x(name text, namespace text, title text, description text,
       version text, status text, website_url text, repository_url text, repository_source text, remotes jsonb,
       packages jsonb, remote_transports text[], package_registries text[], has_remote boolean,
       credentials_declared boolean, completeness smallint, published_at timestamptz,
       registry_updated_at timestamptz, source_url text, content_hash text)
     on conflict (name) do update set namespace = excluded.namespace, source_id = excluded.source_id,
       title = excluded.title, description = excluded.description, version = excluded.version,
       status = excluded.status, website_url = excluded.website_url, repository_url = excluded.repository_url,
       repository_source = excluded.repository_source, remotes = excluded.remotes, packages = excluded.packages,
       remote_transports = excluded.remote_transports, package_registries = excluded.package_registries,
       has_remote = excluded.has_remote, credentials_declared = excluded.credentials_declared,
       completeness = excluded.completeness, published_at = excluded.published_at,
       registry_updated_at = excluded.registry_updated_at, last_observed_at = excluded.last_observed_at,
       source_url = excluded.source_url, content_hash = excluded.content_hash`,
    [JSON.stringify(rows.map(serverJson)), observedAt, sourceId],
  );

  // Re-derive keyword capability mappings for these servers. Curated rows stay,
  // and reviewed servers get no keyword rows at all (applyCuratedServerMappings).
  const names = rows.map((r) => r.name);
  await client.query("delete from server_capabilities where method = 'keyword' and server_name = any($1::text[])", [
    names,
  ]);
  const mappings = rows
    .filter((r) => !(r.name in CURATED_SERVER_CAPABILITIES))
    .flatMap((r) =>
      classifyText(serverClassificationText(r)).map((m) => ({
        server_name: r.name,
        capability: m.capability,
        evidence: m.evidence,
      })),
    );
  if (mappings.length > 0) {
    await client.query(
      `insert into server_capabilities (server_name, capability, method, evidence)
       select server_name, capability, 'keyword', evidence
       from jsonb_to_recordset($1::jsonb) as x(server_name text, capability text, evidence text)
       on conflict (server_name, capability) do nothing`,
      [JSON.stringify(mappings)],
    );
  }
}

/**
 * Makes server_capabilities match CURATED_SERVER_CAPABILITIES: reviewed servers
 * get exactly their reviewed mappings (keyword rows removed), and curated rows
 * for servers dropped from the list are removed. Idempotent; servers not in the
 * catalog are skipped and reported.
 */
export async function applyCuratedServerMappings(): Promise<{ applied: number; missing: string[] }> {
  const names = Object.keys(CURATED_SERVER_CAPABILITIES);
  const rows = Object.entries(CURATED_SERVER_CAPABILITIES).flatMap(([server_name, maps]) =>
    maps.map((m) => ({ server_name, capability: m.capability, evidence: m.note })),
  );
  return withTransaction(async (client) => {
    const present = await client.query<{ name: string }>("select name from servers where name = any($1::text[])", [
      names,
    ]);
    const found = new Set(present.rows.map((r) => r.name));
    await client.query(
      "delete from server_capabilities where server_name = any($1::text[]) or (method = 'curated' and server_name <> all($1::text[]))",
      [names],
    );
    const insert = rows.filter((r) => found.has(r.server_name));
    if (insert.length > 0) {
      await client.query(
        `insert into server_capabilities (server_name, capability, method, evidence)
         select server_name, capability, 'curated', evidence
         from jsonb_to_recordset($1::jsonb) as x(server_name text, capability text, evidence text)`,
        [JSON.stringify(insert)],
      );
    }
    return { applied: insert.length, missing: names.filter((n) => !found.has(n)) };
  });
}

/** Upserts servers (and their publishers and keyword mappings) in one transaction. */
export async function upsertServers(rows: ServerRow[], sourceId: SourceId, observedAt: Date): Promise<number> {
  if (rows.length === 0) return 0;
  await withTransaction((client) => upsertBatch(client, rows, sourceId, observedAt));
  return rows.length;
}

/**
 * After a complete full sync, registry servers that were not observed are no
 * longer listed by the registry: mark them deleted (hidden from public lists).
 */
export async function markUnlisted(sourceId: SourceId, runStartedAt: Date): Promise<number> {
  const rows = await query<{ name: string }>(
    `update servers set status = 'deleted' where source_id = $1 and last_observed_at < $2 and status <> 'deleted'
     returning name`,
    [sourceId, runStartedAt],
  );
  return rows.length;
}
