/**
 * Builds the dataset for the research report "The state of the Official MCP
 * Registry" from a LOCAL copy of the catalog, and writes:
 *
 *   src/content/research/data/<id>.json   read by the report page
 *   public/research/<id>.json             public download (identical)
 *   public/research/<id>.csv              public download (aggregate tables)
 *
 *   DATABASE_URL=postgres://postgres@127.0.0.1:54329/stack_intel \
 *     pnpm --filter web research:registry [--id mcp-registry-2026-12]
 *
 * Read-only queries; refuses non-local databases (never point local commands
 * at production). Run `catalog sync --incremental` first for a fresh snapshot.
 * Only aggregates are written: no publisher contact data, no endpoint URLs.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { closePool, databaseUrl, isLocalDatabaseUrl, query } from "../src/server/db/client";
import { CAPABILITIES } from "../src/catalog/taxonomy";
import { REGISTRY_SOURCE_ID } from "../src/catalog/registry";
import { RegistryReportData, toCsv } from "../src/content/research/registry-report-schema";

/**
 * Well-known providers with a reviewed server in the catalog (src/catalog/curated.ts),
 * matched by brand name as a whole word in the server's short name or title.
 * `namespace` is the provider's own verified registry namespace.
 */
const PROVIDERS: { provider: string; brand: string; namespace: string }[] = [
  { provider: "GitHub", brand: "github", namespace: "io.github.github" },
  { provider: "Stripe", brand: "stripe", namespace: "com.stripe" },
  { provider: "Atlassian", brand: "atlassian", namespace: "com.atlassian" },
  { provider: "Notion", brand: "notion", namespace: "com.notion" },
  { provider: "GitLab", brand: "gitlab", namespace: "com.gitlab" },
  { provider: "Supabase", brand: "supabase", namespace: "com.supabase" },
  { provider: "Perplexity", brand: "perplexity", namespace: "ai.perplexity" },
  { provider: "Sentry", brand: "sentry", namespace: "io.github.getsentry" },
  { provider: "Airtable", brand: "airtable", namespace: "com.airtable" },
  { provider: "Vercel", brand: "vercel", namespace: "com.vercel" },
  { provider: "Firecrawl", brand: "firecrawl", namespace: "io.github.firecrawl" },
  { provider: "MongoDB", brand: "mongodb", namespace: "io.github.mongodb-js" },
  { provider: "PostHog", brand: "posthog", namespace: "com.posthog" },
  { provider: "Browserbase", brand: "browserbase", namespace: "io.github.browserbase" },
  { provider: "Tavily", brand: "tavily", namespace: "io.github.tavily-ai" },
  { provider: "Upstash", brand: "upstash", namespace: "io.github.upstash" },
];

/** Developer hosting platforms, recognised by hostname suffix of a remote endpoint. */
const PLATFORMS: { platform: string; suffixes: string[] }[] = [
  { platform: "Cloudflare Workers", suffixes: ["workers.dev"] },
  { platform: "Apify", suffixes: ["apify.com", "apify.actor"] },
  { platform: "Vercel", suffixes: ["vercel.app"] },
  { platform: "Render", suffixes: ["onrender.com"] },
  { platform: "Railway", suffixes: ["railway.app"] },
  { platform: "Smithery", suffixes: ["smithery.ai"] },
  { platform: "Supabase", suffixes: ["supabase.co"] },
  { platform: "Google Cloud Run", suffixes: ["run.app"] },
  { platform: "Fly.io", suffixes: ["fly.dev"] },
  { platform: "Netlify", suffixes: ["netlify.app"] },
  { platform: "Heroku", suffixes: ["herokuapp.com"] },
  { platform: "Deno Deploy", suffixes: ["deno.dev", "deno.net"] },
  { platform: "Azure", suffixes: ["azurewebsites.net", "azurecontainerapps.io"] },
  { platform: "AWS", suffixes: ["amazonaws.com", "on.aws"] },
  { platform: "ngrok tunnels", suffixes: ["ngrok.app", "ngrok-free.app", "ngrok.io", "ngrok-free.dev"] },
];

const TRANSPORT_LABELS: Record<string, string> = {
  streamable_http: "Streamable HTTP",
  sse: "HTTP+SSE (legacy)",
};
const ECOSYSTEM_LABELS: Record<string, string> = {
  npm: "npm",
  pypi: "PyPI",
  oci: "OCI (containers)",
  mcpb: "MCP bundles (mcpb)",
  cargo: "Cargo",
  nuget: "NuGet",
};

const int = (v: unknown) => Number(v ?? 0);
const iso = (v: unknown) => new Date(v as string).toISOString();

async function main() {
  const idArg = process.argv.indexOf("--id");
  const id = idArg > 0 ? process.argv[idArg + 1]! : "mcp-registry-2026-12";
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!isLocalDatabaseUrl(url)) throw new Error("Refusing to read a non-local database; use a local catalog copy");

  // Runs since (and including) the last successful full sync.
  const runs = await query<{ id: string; mode: "full" | "incremental"; finished_at: Date; records_seen: number }>(
    `select id, mode, finished_at, records_seen from ingestion_runs
      where source_id = $1 and status = 'succeeded' and mode in ('full', 'incremental')
        and id >= (select max(id) from ingestion_runs where source_id = $1 and status = 'succeeded' and mode = 'full' and records_seen > 1000)
      order by id`,
    [REGISTRY_SOURCE_ID],
  );
  if (runs.length === 0) throw new Error("No successful full registry sync found; run `catalog sync --full`");
  const observedAt = runs.at(-1)!.finished_at;

  const [status] = await query<Record<string, string>>(
    `select count(*) filter (where status = 'active') active,
            count(*) filter (where status = 'deprecated') deprecated,
            count(*) filter (where status = 'deleted') deleted,
            count(distinct namespace) filter (where status = 'active') namespaces
       from servers where source_id = $1`,
    [REGISTRY_SOURCE_ID],
  );

  const [access] = await query<Record<string, string>>(
    `select count(*) filter (where has_remote) remote,
            count(*) filter (where jsonb_array_length(packages) > 0) packages,
            count(*) filter (where has_remote and jsonb_array_length(packages) > 0) both_,
            count(*) filter (where has_remote and jsonb_array_length(packages) = 0) remote_only,
            count(*) filter (where not has_remote and jsonb_array_length(packages) > 0) packages_only,
            count(*) filter (where not has_remote and jsonb_array_length(packages) = 0) neither,
            count(*) filter (where credentials_declared) credentials
       from servers where status = 'active' and source_id = $1`,
    [REGISTRY_SOURCE_ID],
  );

  const transports = await query<{ t: string; n: string }>(
    `select t, count(*) n from servers, unnest(remote_transports) t
      where status = 'active' and source_id = $1 group by 1 order by 2 desc`,
    [REGISTRY_SOURCE_ID],
  );
  const ecosystems = await query<{ r: string; n: string }>(
    `select r, count(*) n from servers, unnest(package_registries) r
      where status = 'active' and source_id = $1 group by 1 order by 2 desc`,
    [REGISTRY_SOURCE_ID],
  );

  const verification = await query<{ verification: "github" | "domain"; namespaces: string; servers: string }>(
    `select p.verification, count(distinct p.namespace) namespaces, count(*) servers
       from servers s join publishers p using (namespace)
      where s.status = 'active' and s.source_id = $1 group by 1 order by 1`,
    [REGISTRY_SOURCE_ID],
  );
  const sizes = await query<{ bucket: string; namespaces: string; servers: string }>(
    `with c as (select namespace, count(*) n from servers where status = 'active' and source_id = $1 group by 1)
     select case when n = 1 then '1' when n < 10 then '2-9' when n < 100 then '10-99' else '100+' end bucket,
            count(*) namespaces, sum(n) servers
       from c group by 1`,
    [REGISTRY_SOURCE_ID],
  );
  const [concentration] = await query<{ largest: string; top10: string }>(
    `with c as (select namespace, count(*) n from servers where status = 'active' and source_id = $1 group by 1)
     select max(n) largest, (select sum(n) from (select n from c order by n desc limit 10) t) top10 from c`,
    [REGISTRY_SOURCE_ID],
  );

  const providers = [];
  for (const p of PROVIDERS) {
    const [row] = await query<{ own: string; third: string }>(
      `select count(*) filter (where namespace = $2) own,
              count(*) filter (where namespace <> $2 and (split_part(name, '/', 2) ~* $3 or coalesce(title, '') ~* $3)) third
         from servers where status = 'active' and source_id = $1`,
      [REGISTRY_SOURCE_ID, p.namespace, `\\m${p.brand}\\M`],
    );
    providers.push({ provider: p.provider, namespace: p.namespace, own: int(row?.own), thirdParty: int(row?.third) });
  }

  // Hostnames of remote endpoints, matched by suffix (a.workers.dev, but not notworkers.dev).
  const hosting = [];
  const allSuffixes = PLATFORMS.flatMap((p) => p.suffixes);
  const hostMatch = (suffixes: string[]) =>
    `exists (select 1 from jsonb_array_elements(s.remotes) r
              cross join lateral (select lower(substring(r->>'url' from '^https?://([^/:?#]+)')) h) x
              where ${suffixes.map((_, i) => `(x.h = $${i + 2} or x.h like '%.' || $${i + 2})`).join(" or ")})`;
  for (const p of PLATFORMS) {
    const [row] = await query<{ n: string }>(
      `select count(*) n from servers s where s.status = 'active' and s.source_id = $1 and ${hostMatch(p.suffixes)}`,
      [REGISTRY_SOURCE_ID, ...p.suffixes],
    );
    hosting.push({ platform: p.platform, suffixes: p.suffixes, servers: int(row?.n) });
  }
  const [anyHost] = await query<{ n: string }>(
    `select count(*) n from servers s where s.status = 'active' and s.source_id = $1 and ${hostMatch(allSuffixes)}`,
    [REGISTRY_SOURCE_ID, ...allSuffixes],
  );

  const [recency] = await query<{ d30: string; d90: string; earliest: Date }>(
    `select count(*) filter (where published_at >= $2::timestamptz - interval '30 days') d30,
            count(*) filter (where published_at >= $2::timestamptz - interval '90 days') d90,
            min(published_at) earliest
       from servers where status = 'active' and source_id = $1`,
    [REGISTRY_SOURCE_ID, observedAt],
  );
  const months = await query<{ m: string; n: string }>(
    `select coalesce(to_char(published_at at time zone 'UTC', 'YYYY-MM'), 'unknown') m, count(*) n
       from servers where status = 'active' and source_id = $1 group by 1 order by 1`,
    [REGISTRY_SOURCE_ID],
  );
  if (months.some((m) => m.m === "unknown"))
    throw new Error("Active servers without a publication date; extend the schema first");

  const caps = await query<{ capability: string; servers: string; reviewed: string }>(
    `select sc.capability, count(*) servers, count(*) filter (where sc.method = 'curated') reviewed
       from server_capabilities sc join servers s on s.name = sc.server_name
      where s.status = 'active' and s.source_id = $1 group by 1`,
    [REGISTRY_SOURCE_ID],
  );
  const [tools] = await query<{ servers: string; tools: string }>(
    `select count(distinct t.server_name) servers, count(*) tools
       from tools t join servers s on s.name = t.server_name where s.status = 'active'`,
  );

  const capByslug = new Map(caps.map((c) => [c.capability, c]));
  const bucketOrder = ["1", "2-9", "10-99", "100+"];
  const bucketLabel: Record<string, string> = {
    "1": "1 server",
    "2-9": "2–9 servers",
    "10-99": "10–99 servers",
    "100+": "100 or more",
  };

  const data = RegistryReportData.parse({
    id,
    generatedAt: new Date().toISOString(),
    snapshot: {
      observedAt: iso(observedAt),
      source: { name: "Official MCP Registry", url: "https://registry.modelcontextprotocol.io" },
      runs: runs.map((r) => ({
        id: int(r.id),
        mode: r.mode,
        finishedAt: iso(r.finished_at),
        records: int(r.records_seen),
      })),
    },
    totals: {
      active: int(status?.active),
      deprecated: int(status?.deprecated),
      deleted: int(status?.deleted),
      namespaces: int(status?.namespaces),
    },
    access: {
      remote: int(access?.remote),
      packages: int(access?.packages),
      remoteAndPackages: int(access?.both_),
      remoteOnly: int(access?.remote_only),
      packagesOnly: int(access?.packages_only),
      neither: int(access?.neither),
      credentialsDeclared: int(access?.credentials),
    },
    transports: transports.map((t) => ({ id: t.t, label: TRANSPORT_LABELS[t.t] ?? t.t, servers: int(t.n) })),
    ecosystems: ecosystems.map((e) => ({ id: e.r, label: ECOSYSTEM_LABELS[e.r] ?? e.r, servers: int(e.n) })),
    namespaces: {
      verification: verification.map((v) => ({
        method: v.verification,
        namespaces: int(v.namespaces),
        servers: int(v.servers),
      })),
      sizes: bucketOrder.map((b) => {
        const row = sizes.find((s) => s.bucket === b);
        return { bucket: b, label: bucketLabel[b]!, namespaces: int(row?.namespaces), servers: int(row?.servers) };
      }),
      largest: int(concentration?.largest),
      top10Servers: int(concentration?.top10),
    },
    providers,
    hosting: {
      platforms: hosting.filter((h) => h.servers > 0).sort((a, b) => b.servers - a.servers),
      anyListed: int(anyHost?.n),
    },
    recency: {
      last30Days: int(recency?.d30),
      last90Days: int(recency?.d90),
      earliest: iso(recency?.earliest),
      byMonth: months.map((m) => ({ month: m.m, servers: int(m.n) })),
    },
    capabilities: CAPABILITIES.map((c) => ({
      slug: c.slug,
      name: c.name,
      servers: int(capByslug.get(c.slug)?.servers),
      reviewed: int(capByslug.get(c.slug)?.reviewed),
    })).sort((a, b) => b.servers - a.servers),
    tools: { serversWithObservedTools: int(tools?.servers), toolsObserved: int(tools?.tools) },
  });

  const root = join(import.meta.dirname, "..");
  const json = JSON.stringify(data, null, 2) + "\n";
  const out = [
    [join(root, "src/content/research/data", `${id}.json`), json],
    [join(root, "public/research", `${id}.json`), json],
    [join(root, "public/research", `${id}.csv`), toCsv(data)],
  ] as const;
  for (const [file, body] of out) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
    console.log(`wrote ${file.replace(`${root}/`, "")}`);
  }
  console.log(
    `${data.totals.active} active servers, ${data.totals.namespaces} namespaces, snapshot ${data.snapshot.observedAt}`,
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
