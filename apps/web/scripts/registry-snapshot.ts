/**
 * Registry snapshot: aggregate, source-attributed statistics from the
 * Official MCP Registry for public pages (e.g. the homepage).
 *
 *   pnpm --filter web registry:snapshot
 *
 * - Contacts ONE fixed, approved host (no user-supplied URLs).
 * - Polite: sequential pages, delay between requests, bounded retries.
 * - Every page is validated; the output is validated again on import.
 * - Writes src/content/registry-snapshot.json (committed, with provenance).
 *
 * This is deliberately small. Full catalog ingestion (servers, versions,
 * tools, capabilities into Postgres) arrives in Step 4.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { RegistrySnapshot, TRACKED_SERVERS } from "../src/content/registry-snapshot-schema";

const REGISTRY = "https://registry.modelcontextprotocol.io";
const LIST_PATH = "/v0/servers?version=latest&limit=100";
const DELAY_MS = 250;
const MAX_PAGES = 1000;

const Entry = z.object({
  server: z
    .object({
      name: z.string(),
      version: z.string(),
      remotes: z
        .array(z.object({ type: z.string(), headers: z.array(z.record(z.string(), z.unknown())).optional() }))
        .optional(),
      packages: z.array(z.object({ registryType: z.string().optional() }).passthrough()).optional(),
      repository: z.object({ url: z.string().optional() }).passthrough().optional(),
    })
    .passthrough(),
  _meta: z
    .object({
      "io.modelcontextprotocol.registry/official": z
        .object({ status: z.string(), isLatest: z.boolean(), publishedAt: z.string().optional() })
        .passthrough(),
    })
    .passthrough(),
});
const Page = z.object({
  servers: z.array(Entry),
  metadata: z.object({ nextCursor: z.string().nullish(), count: z.number() }).passthrough(),
});
type Entry = z.infer<typeof Entry>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(cursor?: string): Promise<z.infer<typeof Page>> {
  const url = `${REGISTRY}${LIST_PATH}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { accept: "application/json" }, redirect: "error" });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { fatal: true });
      return Page.parse(await res.json());
    } catch (err) {
      if ((err as { fatal?: boolean }).fatal || attempt >= 4) throw err;
      await sleep(1000 * 2 ** attempt);
    }
  }
}

function requiresHeaders(entry: Entry): boolean {
  return (entry.server.remotes ?? []).some((r) =>
    (r.headers ?? []).some((h) => h.isRequired === true || h.isSecret === true),
  );
}

async function main() {
  const byName = new Map<string, Entry>();
  let cursor: string | undefined;
  let pages = 0;
  do {
    const page = await fetchPage(cursor);
    pages++;
    for (const entry of page.servers) {
      if (entry._meta["io.modelcontextprotocol.registry/official"].isLatest) byName.set(entry.server.name, entry);
    }
    cursor = page.metadata.nextCursor ?? undefined;
    if (cursor) await sleep(DELAY_MS);
  } while (cursor && pages < MAX_PAGES);
  if (pages >= MAX_PAGES) throw new Error("Page limit reached; refusing to write a partial snapshot");

  const all = [...byName.values()];
  const active = all.filter((e) => e._meta["io.modelcontextprotocol.registry/official"].status === "active");
  const hasRemote = (e: Entry) => (e.server.remotes ?? []).length > 0;
  const hasPackage = (e: Entry) => (e.server.packages ?? []).length > 0;

  const packagesByRegistry: Record<string, number> = {};
  for (const e of active) {
    for (const type of new Set((e.server.packages ?? []).map((p) => p.registryType ?? "unknown"))) {
      packagesByRegistry[type] = (packagesByRegistry[type] ?? 0) + 1;
    }
  }

  const snapshot = RegistrySnapshot.parse({
    schemaVersion: 1,
    source: {
      kind: "official_mcp_registry",
      name: "Official MCP Registry",
      url: `${REGISTRY}${LIST_PATH}`,
    },
    observedAt: new Date().toISOString(),
    pagesFetched: pages,
    totals: {
      latestEntries: all.length,
      active: active.length,
      deprecated: all.filter((e) => e._meta["io.modelcontextprotocol.registry/official"].status === "deprecated")
        .length,
      withRemote: active.filter(hasRemote).length,
      packageOnly: active.filter((e) => hasPackage(e) && !hasRemote(e)).length,
      remoteAndPackage: active.filter((e) => hasPackage(e) && hasRemote(e)).length,
      remoteDeclaresRequiredHeaders: active.filter(requiresHeaders).length,
      namespaces: new Set(active.map((e) => e.server.name.split("/")[0])).size,
    },
    packagesByRegistry,
    tracked: TRACKED_SERVERS.map(({ name, provider }) => {
      const e = byName.get(name);
      const meta = e?._meta["io.modelcontextprotocol.registry/official"];
      return e
        ? {
            name,
            provider,
            found: true,
            version: e.server.version,
            status: meta!.status,
            remotes: (e.server.remotes ?? []).length,
            packages: (e.server.packages ?? []).length,
            repositoryUrl: e.server.repository?.url,
            publishedAt: meta!.publishedAt,
          }
        : { name, provider, found: false };
    }),
  });

  const out = fileURLToPath(new URL("../src/content/registry-snapshot.json", import.meta.url));
  writeFileSync(out, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`Fetched ${pages} pages, ${all.length} latest entries (${active.length} active). Wrote ${out}`);
}

main().catch((err) => {
  console.error("Registry snapshot failed; nothing was written.", err);
  process.exit(1);
});
