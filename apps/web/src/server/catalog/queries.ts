import "server-only";
import { catalogQuery as query } from "@/server/db/catalog-query";
import { PAGE_SIZE, type ExploreParams } from "@/catalog/explore-params";
import { complementsOf } from "@/catalog/taxonomy";
import type {
  CapabilityMapping,
  CapabilityStats,
  CatalogStatus,
  Page,
  ServerDetail,
  ServerListItem,
  ToolDetail,
  ToolSummary,
} from "./types";

/**
 * Read-only catalog queries for public pages. All input arrives pre-validated
 * (explore-params.ts) and is passed as bind parameters, never interpolated.
 * Result sizes are bounded; the full catalog is never sent to the browser.
 */

const iso = (v: Date | string | null): string | null => (v ? new Date(v).toISOString() : null);

/** Escapes LIKE wildcards so user text matches literally. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

class Sql {
  params: unknown[] = [];
  bind(value: unknown): string {
    this.params.push(value);
    return `$${this.params.length}`;
  }
}

const TSQUERY = (p: string) => `(websearch_to_tsquery('simple', ${p}) || websearch_to_tsquery('english', ${p}))`;

function serverFilters(sql: Sql, p: ExploreParams, opts: { skipCap?: boolean } = {}): string[] {
  const where = [p.deprecated ? "s.status in ('active', 'deprecated')" : "s.status = 'active'"];
  if (p.q) {
    const q = sql.bind(p.q);
    const like = sql.bind(likePattern(p.q));
    // search_name is the registry name without the "io.github." verification
    // scheme (migration 0002), so the scheme itself never counts as a match.
    where.push(
      `(s.search @@ ${TSQUERY(q)} or s.search_name ilike ${like} escape '\\' or s.title ilike ${like} escape '\\')`,
    );
  }
  if (p.cap && !opts.skipCap) {
    where.push(
      `exists (select 1 from server_capabilities sc where sc.server_name = s.name and sc.capability = ${sql.bind(p.cap)})`,
    );
  }
  if (p.conn === "remote") where.push("s.has_remote");
  if (p.conn === "local") where.push("not s.has_remote and cardinality(s.package_registries) > 0");
  if (p.creds === "none") where.push("not s.credentials_declared");
  if (p.creds === "declared") where.push("s.credentials_declared");
  if (p.pub) where.push(`pb.verification = ${sql.bind(p.pub)}`);
  if (p.ns) where.push(`s.namespace = ${sql.bind(p.ns)}`);
  if (p.observed) where.push("exists (select 1 from tools t where t.server_name = s.name)");
  return where;
}

type ServerListRow = {
  name: string;
  title: string | null;
  description: string;
  version: string;
  status: ServerListItem["status"];
  has_remote: boolean;
  remote_transports: string[];
  package_registries: string[];
  credentials_declared: boolean;
  completeness: number;
  registry_updated_at: Date | null;
  namespace: string;
  verification: "github" | "domain";
  display_name: string;
  tool_count: number;
  capabilities: string[] | null;
};

const SERVER_LIST_COLUMNS = `s.name, s.title, s.description, s.version, s.status, s.has_remote, s.remote_transports,
  s.package_registries, s.credentials_declared, s.completeness, s.registry_updated_at, s.namespace,
  pb.verification, pb.display_name,
  (select count(*)::int from tools t where t.server_name = s.name) as tool_count,
  (select array_agg(sc.capability order by sc.capability) from server_capabilities sc where sc.server_name = s.name) as capabilities`;

const toListItem = (r: ServerListRow): ServerListItem => ({
  name: r.name,
  title: r.title,
  description: r.description,
  version: r.version,
  status: r.status,
  hasRemote: r.has_remote,
  remoteTransports: r.remote_transports,
  packageRegistries: r.package_registries,
  credentialsDeclared: r.credentials_declared,
  completeness: r.completeness,
  registryUpdatedAt: iso(r.registry_updated_at),
  publisher: { namespace: r.namespace, verification: r.verification, displayName: r.display_name },
  toolCount: r.tool_count,
  capabilities: r.capabilities ?? [],
});

export async function searchServers(p: ExploreParams): Promise<Page<ServerListItem>> {
  const sql = new Sql();
  const where = serverFilters(sql, p).join(" and ");
  const countSql = new Sql();
  const countWhere = serverFilters(countSql, p).join(" and ");

  let order: string;
  switch (p.sort) {
    case "relevance": {
      const q = sql.bind(p.q);
      order = `(lower(coalesce(s.title, '')) = lower(${q}) or lower(split_part(s.name, '/', 2)) = lower(${q})) desc,
        ts_rank_cd(s.search, ${TSQUERY(q)}) desc, s.completeness desc, s.name`;
      break;
    }
    case "updated":
      order = "s.registry_updated_at desc nulls last, s.name";
      break;
    case "name":
      order = "s.name";
      break;
    default:
      order = `exists (select 1 from tools t where t.server_name = s.name) desc, s.completeness desc,
        (pb.verification = 'domain') desc, s.registry_updated_at desc nulls last, s.name`;
  }
  const limit = sql.bind(PAGE_SIZE);
  const offset = sql.bind((p.page - 1) * PAGE_SIZE);

  const [rows, count] = await Promise.all([
    query<ServerListRow>(
      `select ${SERVER_LIST_COLUMNS} from servers s join publishers pb on pb.namespace = s.namespace
       where ${where} order by ${order} limit ${limit} offset ${offset}`,
      sql.params,
    ),
    query<{ n: number }>(
      `select count(*)::int as n from servers s join publishers pb on pb.namespace = s.namespace where ${countWhere}`,
      countSql.params,
    ),
  ]);
  return { rows: rows.map(toListItem), total: count[0]?.n ?? 0, page: p.page, pageSize: PAGE_SIZE };
}

/** Server counts per capability under the current filters (ignoring the capability filter itself). */
export async function capabilityFacets(p: ExploreParams): Promise<Record<string, number>> {
  const sql = new Sql();
  const where = serverFilters(sql, p, { skipCap: true }).join(" and ");
  const rows = await query<{ capability: string; n: number }>(
    `select sc.capability, count(*)::int as n from server_capabilities sc
       join servers s on s.name = sc.server_name join publishers pb on pb.namespace = s.namespace
     where ${where} group by sc.capability`,
    sql.params,
  );
  return Object.fromEntries(rows.map((r) => [r.capability, r.n]));
}

type ToolRow = {
  server_name: string;
  name: string;
  title: string | null;
  description: string;
  annotations: Record<string, unknown> | null;
  capabilities: string[] | null;
};

const toToolSummary = (r: ToolRow): ToolSummary => ({
  serverName: r.server_name,
  name: r.name,
  title: r.title,
  description: r.description,
  readOnlyHint: typeof r.annotations?.readOnlyHint === "boolean" ? (r.annotations.readOnlyHint as boolean) : null,
  capabilities: r.capabilities ?? [],
});

const TOOL_COLUMNS = `t.server_name, t.name, t.title, t.description, t.annotations,
  (select array_agg(tc.capability order by tc.capability) from tool_capabilities tc
    where tc.server_name = t.server_name and tc.tool_name = t.name) as capabilities`;

export async function searchTools(p: ExploreParams): Promise<Page<ToolSummary>> {
  const build = (sql: Sql) => {
    const where = ["s.status in ('active', 'deprecated')"];
    if (p.q) {
      const q = sql.bind(p.q);
      const like = sql.bind(likePattern(p.q));
      where.push(`(t.search @@ ${TSQUERY(q)} or t.name ilike ${like} escape '\\')`);
    }
    if (p.cap) {
      where.push(
        `exists (select 1 from tool_capabilities tc where tc.server_name = t.server_name and tc.tool_name = t.name and tc.capability = ${sql.bind(p.cap)})`,
      );
    }
    if (p.ns) where.push(`s.namespace = ${sql.bind(p.ns)}`);
    return where.join(" and ");
  };
  const sql = new Sql();
  const where = build(sql);
  const countSql = new Sql();
  const countWhere = build(countSql);
  const order = p.q
    ? `ts_rank_cd(t.search, ${TSQUERY(sql.bind(p.q))}) desc, t.server_name, t.name`
    : "t.server_name, t.name";
  const limit = sql.bind(PAGE_SIZE);
  const offset = sql.bind((p.page - 1) * PAGE_SIZE);
  const [rows, count] = await Promise.all([
    query<ToolRow>(
      `select ${TOOL_COLUMNS} from tools t join servers s on s.name = t.server_name
       where ${where} order by ${order} limit ${limit} offset ${offset}`,
      sql.params,
    ),
    query<{ n: number }>(
      `select count(*)::int as n from tools t join servers s on s.name = t.server_name where ${countWhere}`,
      countSql.params,
    ),
  ]);
  return { rows: rows.map(toToolSummary), total: count[0]?.n ?? 0, page: p.page, pageSize: PAGE_SIZE };
}

export async function getServer(name: string): Promise<ServerDetail | null> {
  const rows = await query<
    ServerListRow & {
      website_url: string | null;
      repository_url: string | null;
      remotes: ServerDetail["remotes"];
      packages: ServerDetail["packages"];
      published_at: Date | null;
      first_observed_at: Date;
      last_observed_at: Date;
      source_url: string;
      source_id: string;
      data_class: string;
      content_hash: string;
    }
  >(
    `select ${SERVER_LIST_COLUMNS}, s.website_url, s.repository_url, s.remotes, s.packages, s.published_at,
       s.first_observed_at, s.last_observed_at, s.source_url, s.source_id, cs.data_class, s.content_hash
     from servers s join publishers pb on pb.namespace = s.namespace join catalog_sources cs on cs.id = s.source_id
     where s.name = $1 and s.status <> 'deleted'`,
    [name],
  );
  const r = rows[0];
  if (!r) return null;
  const [caps, tools, toolMeta] = await Promise.all([
    query<CapabilityMapping>(
      `select sc.capability, sc.method, sc.evidence from server_capabilities sc join capabilities c on c.slug = sc.capability
       where sc.server_name = $1 order by c.sort_order`,
      [name],
    ),
    query<ToolRow>(`select ${TOOL_COLUMNS} from tools t where t.server_name = $1 order by t.name limit 500`, [name]),
    query<{ discovered_at: Date; protocol_version: string | null; endpoint_url: string }>(
      "select discovered_at, protocol_version, endpoint_url from tools where server_name = $1 order by discovered_at desc limit 1",
      [name],
    ),
  ]);
  const base = toListItem(r);
  return {
    ...base,
    websiteUrl: r.website_url,
    repositoryUrl: r.repository_url,
    remotes: r.remotes,
    packages: r.packages,
    publishedAt: iso(r.published_at),
    firstObservedAt: iso(r.first_observed_at)!,
    lastObservedAt: iso(r.last_observed_at)!,
    sourceUrl: r.source_url,
    sourceId: r.source_id,
    dataClass: r.data_class,
    contentHash: r.content_hash,
    capabilities: caps,
    tools: tools.map(toToolSummary),
    toolsDiscoveredAt: iso(toolMeta[0]?.discovered_at ?? null),
    toolsProtocolVersion: toolMeta[0]?.protocol_version ?? null,
    toolsEndpoint: toolMeta[0]?.endpoint_url ?? null,
  };
}

export async function getTool(serverName: string, toolName: string): Promise<ToolDetail | null> {
  const rows = await query<{
    server_name: string;
    name: string;
    title: string | null;
    description: string;
    input_schema: Record<string, unknown>;
    output_schema: Record<string, unknown> | null;
    annotations: Record<string, unknown> | null;
    server_version: string;
    server_reported_version: string | null;
    protocol_version: string | null;
    endpoint_url: string;
    discovered_at: Date;
    content_hash: string;
    source_id: string;
    data_class: string;
    server_title: string | null;
    server_status: string;
    namespace: string;
    verification: "github" | "domain";
    display_name: string;
  }>(
    `select t.*, cs.data_class, s.title as server_title, s.status as server_status, s.namespace,
       pb.verification, pb.display_name
     from tools t join servers s on s.name = t.server_name join publishers pb on pb.namespace = s.namespace
       join catalog_sources cs on cs.id = t.source_id
     where t.server_name = $1 and t.name = $2 and s.status <> 'deleted'`,
    [serverName, toolName],
  );
  const r = rows[0];
  if (!r) return null;
  const caps = await query<CapabilityMapping>(
    `select tc.capability, tc.method, tc.evidence from tool_capabilities tc join capabilities c on c.slug = tc.capability
     where tc.server_name = $1 and tc.tool_name = $2 order by c.sort_order`,
    [serverName, toolName],
  );
  const capSlugs = caps.map((c) => c.capability);
  const complementSlugs = [...new Set(capSlugs.flatMap(complementsOf))].filter((c) => !capSlugs.includes(c));
  const [alternatives, complements] = await Promise.all([
    capSlugs.length
      ? query<ToolRow & { shared: string }>(
          `select distinct on (t.server_name, t.name) ${TOOL_COLUMNS}, tc.capability as shared
           from tool_capabilities tc join tools t on t.server_name = tc.server_name and t.name = tc.tool_name
             join servers s on s.name = t.server_name
           where tc.capability = any($1::text[]) and t.server_name <> $2 and s.status = 'active'
           order by t.server_name, t.name limit 12`,
          [capSlugs, serverName],
        )
      : Promise.resolve([]),
    complementSlugs.length
      ? query<ToolRow & { via: string }>(
          `select distinct on (t.server_name, t.name) ${TOOL_COLUMNS}, tc.capability as via
           from tool_capabilities tc join tools t on t.server_name = tc.server_name and t.name = tc.tool_name
             join servers s on s.name = t.server_name
           where tc.capability = any($1::text[]) and s.status = 'active'
           order by t.server_name, t.name limit 12`,
          [complementSlugs],
        )
      : Promise.resolve([]),
  ]);
  return {
    serverName: r.server_name,
    name: r.name,
    title: r.title,
    description: r.description,
    inputSchema: r.input_schema,
    outputSchema: r.output_schema,
    annotations: r.annotations,
    serverVersion: r.server_version,
    serverReportedVersion: r.server_reported_version,
    protocolVersion: r.protocol_version,
    endpointUrl: r.endpoint_url,
    discoveredAt: iso(r.discovered_at)!,
    contentHash: r.content_hash,
    sourceId: r.source_id,
    dataClass: r.data_class,
    server: {
      title: r.server_title,
      status: r.server_status,
      publisher: { namespace: r.namespace, verification: r.verification, displayName: r.display_name },
    },
    capabilities: caps,
    alternatives: alternatives.map((a) => ({ ...toToolSummary(a), sharedCapability: a.shared })),
    complements: complements.map((c) => ({ ...toToolSummary(c), viaCapability: c.via })),
  };
}

export async function listCapabilityStats(): Promise<CapabilityStats[]> {
  const rows = await query<{
    slug: string;
    name: string;
    description: string;
    category: string;
    server_count: number;
    tool_count: number;
  }>(
    `select c.slug, c.name, c.description, c.category,
       (select count(*)::int from server_capabilities sc join servers s on s.name = sc.server_name
         where sc.capability = c.slug and s.status = 'active') as server_count,
       (select count(*)::int from tool_capabilities tc where tc.capability = c.slug) as tool_count
     from capabilities c order by c.sort_order`,
  );
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    description: r.description,
    category: r.category,
    serverCount: r.server_count,
    toolCount: r.tool_count,
  }));
}

export async function capabilityTools(slug: string): Promise<(ToolSummary & { method: string; evidence: string })[]> {
  const rows = await query<ToolRow & { method: string; evidence: string }>(
    `select ${TOOL_COLUMNS}, tc.method, tc.evidence from tool_capabilities tc
       join tools t on t.server_name = tc.server_name and t.name = tc.tool_name join servers s on s.name = t.server_name
     where tc.capability = $1 and s.status = 'active' order by t.server_name, t.name limit 200`,
    [slug],
  );
  return rows.map((r) => ({ ...toToolSummary(r), method: r.method, evidence: r.evidence }));
}

export async function catalogStatus(): Promise<CatalogStatus> {
  const [registry, discovery, counts] = await Promise.all([
    query<{ finished_at: Date; records_written: number; mode: string }>(
      `select finished_at, records_written, mode from ingestion_runs
       where source_id in ('official_mcp_registry', 'test_fixture') and status = 'succeeded'
       order by finished_at desc limit 1`,
    ),
    query<{ finished_at: Date; records_written: number }>(
      `select finished_at, records_written from ingestion_runs
       where source_id = 'tools_list_discovery' and status = 'succeeded' order by finished_at desc limit 1`,
    ),
    query<{ active: number; tools: number; tool_servers: number }>(
      `select (select count(*)::int from servers where status = 'active') as active,
         (select count(*)::int from tools) as tools,
         (select count(distinct server_name)::int from tools) as tool_servers`,
    ),
  ]);
  return {
    registry: registry[0]
      ? { finishedAt: iso(registry[0].finished_at)!, written: registry[0].records_written, mode: registry[0].mode }
      : null,
    discovery: discovery[0]
      ? { finishedAt: iso(discovery[0].finished_at)!, written: discovery[0].records_written }
      : null,
    activeServers: counts[0]?.active ?? 0,
    tools: counts[0]?.tools ?? 0,
    toolServers: counts[0]?.tool_servers ?? 0,
  };
}

export interface PublisherProfile {
  namespace: string;
  verification: "github" | "domain";
  displayName: string;
  firstObservedAt: string;
  lastObservedAt: string;
  active: number;
  deprecated: number;
  hosted: number;
  withTools: number;
  servers: ServerListItem[];
}

/** A registry namespace with counts and its best-documented active servers (first page). */
export async function getPublisherProfile(namespace: string, limit = 12): Promise<PublisherProfile | null> {
  const [pub] = await query<{
    namespace: string;
    verification: "github" | "domain";
    display_name: string;
    first_observed_at: Date;
    last_observed_at: Date;
    active: number;
    deprecated: number;
    hosted: number;
    with_tools: number;
  }>(
    `select p.namespace, p.verification, p.display_name, p.first_observed_at, p.last_observed_at,
       count(s.name) filter (where s.status = 'active')::int as active,
       count(s.name) filter (where s.status = 'deprecated')::int as deprecated,
       count(s.name) filter (where s.status = 'active' and s.has_remote)::int as hosted,
       count(s.name) filter (where s.status = 'active' and exists (select 1 from tools t where t.server_name = s.name))::int as with_tools
     from publishers p left join servers s on s.namespace = p.namespace
     where p.namespace = $1
     group by p.namespace`,
    [namespace],
  );
  if (!pub) return null;
  const servers = await searchServers({
    view: "servers",
    q: "",
    cap: null,
    conn: null,
    creds: null,
    pub: null,
    ns: namespace,
    observed: false,
    deprecated: false,
    sort: "documented",
    page: 1,
  });
  return {
    namespace: pub.namespace,
    verification: pub.verification,
    displayName: pub.display_name,
    firstObservedAt: iso(pub.first_observed_at)!,
    lastObservedAt: iso(pub.last_observed_at)!,
    active: pub.active,
    deprecated: pub.deprecated,
    hosted: pub.hosted,
    withTools: pub.with_tools,
    servers: servers.rows.slice(0, limit),
  };
}
