/**
 * Catalog ingestion CLI.
 *
 *   pnpm --filter web catalog migrate
 *   pnpm --filter web catalog sync --full [--max-pages N]   # Official MCP Registry, all latest versions
 *   pnpm --filter web catalog sync --incremental            # only entries updated since the last run
 *   pnpm --filter web catalog discover [--server NAME]      # tools/list on approved endpoints only
 *   pnpm --filter web catalog curate                        # apply reviewed server mappings (runs after sync)
 *   pnpm --filter web catalog load-fixture PATH             # synthetic test data, local databases only
 *   pnpm --filter web catalog stats
 *   pnpm --filter web catalog deploy-sync                   # Vercel production builds only (see build-sync.ts)
 *
 * Requires DATABASE_URL. Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1.
 * Every run is recorded in ingestion_runs, including failures.
 */
import { readFileSync } from "node:fs";
import { closePool, databaseUrl, getPool, isLocalDatabaseUrl, query } from "../src/server/db/client";
import { migrate } from "../src/server/db/migrate";
import {
  dedupeLatest,
  normalizeEntry,
  parseEntry,
  REGISTRY_SOURCE_ID,
  type RegistryEntry,
} from "../src/catalog/registry";
import { APPROVED_ENDPOINTS } from "../src/catalog/discovery-policy";
import { listPages } from "./catalog/registry-client";
import { discoverTools } from "./catalog/discover";
import {
  ensureReferenceData,
  finishRun,
  lastSuccessfulRun,
  applyCuratedServerMappings,
  markUnlisted,
  startRun,
  upsertServers,
  type RunCounts,
} from "./catalog/writer";
import { replaceServerTools, resetLocalCatalog } from "./catalog/tools-writer";
import { buildSyncGate, CATALOG_SYNC_LOCK } from "./catalog/build-sync";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

async function prepare() {
  const result = await migrate();
  if (result.applied.length) console.log(`Applied migrations: ${result.applied.join(", ")}`);
  await ensureReferenceData();
}

async function syncCommand() {
  const incremental = flag("--incremental");
  if (!incremental && !flag("--full")) throw new Error("Choose --full or --incremental");
  const maxPages = option("--max-pages") ? Number(option("--max-pages")) : undefined;
  await sync(incremental ? "incremental" : "full", maxPages);
}

async function sync(mode: "full" | "incremental", maxPages?: number) {
  const incremental = mode === "incremental";
  await prepare();

  let updatedSince: Date | undefined;
  if (incremental) {
    const last = await lastSuccessfulRun(REGISTRY_SOURCE_ID, ["full", "incremental"]);
    if (!last) throw new Error("No previous complete sync; run with --full first");
    updatedSince = new Date(last.getTime() - 15 * 60_000);
  }

  const observedAt = new Date();
  const partial = maxPages !== undefined;
  const runId = await startRun(REGISTRY_SOURCE_ID, mode, {
    updatedSince: updatedSince?.toISOString() ?? null,
    ...(partial ? { maxPages, partial: true } : {}),
  });
  const counts: RunCounts = { pages: 0, seen: 0, written: 0, rejected: 0 };
  const rejections: string[] = [];
  try {
    for await (const page of listPages({ updatedSince })) {
      counts.pages++;
      counts.seen += page.servers.length;
      const entries: RegistryEntry[] = [];
      for (const raw of page.servers) {
        const parsed = parseEntry(raw);
        if (parsed.ok) entries.push(parsed.entry);
        else {
          counts.rejected++;
          if (rejections.length < 20) rejections.push(`${parsed.name ?? "(unnamed)"}: ${parsed.reason}`);
        }
      }
      counts.written += await upsertServers(dedupeLatest(entries).map(normalizeEntry), REGISTRY_SOURCE_ID, observedAt);
      if (counts.pages % 50 === 0) console.log(`  ${counts.pages} pages, ${counts.written} servers written`);
      if (partial && counts.pages >= maxPages!) break;
    }
    if (mode === "full" && !partial) {
      const unlisted = await markUnlisted(REGISTRY_SOURCE_ID, observedAt);
      if (unlisted) console.log(`Marked ${unlisted} servers no longer listed by the registry as deleted`);
    }
    await finishRun(runId, "succeeded", counts);
    await curate();
    console.log(
      `Sync ${mode}${partial ? " (partial)" : ""} succeeded: ${counts.pages} pages, ${counts.seen} entries, ` +
        `${counts.written} written, ${counts.rejected} rejected`,
    );
    if (rejections.length) console.log(`First rejections:\n  ${rejections.join("\n  ")}`);
  } catch (err) {
    await finishRun(runId, "failed", counts, String(err));
    throw err;
  }
}

async function curate() {
  const { applied, missing } = await applyCuratedServerMappings();
  console.log(`Reviewed server mappings: ${applied} applied`);
  if (missing.length) console.warn(`Reviewed servers not in the catalog (skipped): ${missing.join(", ")}`);
}

async function discoverCommand() {
  if ((await discover(option("--server"))) === "failed") process.exitCode = 1;
}

async function discover(only?: string): Promise<"succeeded" | "failed"> {
  await prepare();
  const endpoints = APPROVED_ENDPOINTS.filter((e) => !only || e.server === only);
  if (endpoints.length === 0) throw new Error(`No approved endpoint for ${only}`);
  const runId = await startRun("tools_list_discovery", "discovery", { servers: endpoints.map((e) => e.server) });
  const counts: RunCounts = { pages: 0, seen: 0, written: 0, rejected: 0 };
  const failures: string[] = [];
  for (const endpoint of endpoints) {
    const server = await query<{ version: string }>("select version from servers where name = $1", [endpoint.server]);
    if (!server[0]) {
      failures.push(`${endpoint.server}: not in catalog (sync the registry first)`);
      continue;
    }
    try {
      const result = await discoverTools(endpoint, { approved: APPROVED_ENDPOINTS });
      counts.pages++;
      counts.seen += result.tools.length + result.rejected.length;
      counts.rejected += result.rejected.length;
      counts.written += await replaceServerTools(endpoint.server, server[0].version, result, "tools_list_discovery");
      console.log(
        `${endpoint.server}: ${result.tools.length} tools (protocol ${result.protocolVersion ?? "unknown"}, ` +
          `${result.rejected.length} rejected)`,
      );
    } catch (err) {
      // Never substitute anything for a failed live call: record and report it.
      failures.push(`${endpoint.server}: ${String(err).slice(0, 300)}`);
    }
  }
  const status = failures.length === endpoints.length ? "failed" : "succeeded";
  await finishRun(runId, status, counts, failures.length ? failures.join("\n") : undefined);
  if (failures.length) console.error(`Discovery failures:\n  ${failures.join("\n  ")}`);
  return status;
}

/**
 * Loads the catalog during a Vercel production build (gate: build-sync.ts).
 * First run: migrations + full registry sync, which must succeed or the build
 * fails (a partial catalog never ships as if complete). Later runs: incremental
 * sync and tool discovery; their failures are logged and the build continues,
 * leaving the last complete catalog in place.
 */
async function deploySync() {
  const gate = buildSyncGate(process.env);
  if (!gate.run) {
    console.log(`Catalog build sync skipped: ${gate.reason}`);
    return;
  }
  process.env.DATABASE_URL = gate.databaseUrl;
  // Bulk writes on a small, possibly cold compute need more than the page default.
  process.env.DATABASE_STATEMENT_TIMEOUT_MS ??= "120000";

  const lock = await getPool().connect();
  try {
    const { rows } = await lock.query<{ locked: boolean }>("select pg_try_advisory_lock($1) as locked", [
      CATALOG_SYNC_LOCK,
    ]);
    if (!rows[0]?.locked) {
      console.log("Catalog build sync skipped: another sync holds the lock");
      return;
    }
    await prepare();
    const complete = await lastSuccessfulRun(REGISTRY_SOURCE_ID, ["full"]);
    if (!complete) {
      console.log("No complete catalog yet: running a full registry sync");
      await sync("full");
    } else {
      try {
        await sync("incremental");
      } catch (err) {
        console.warn(`Incremental sync failed; keeping the catalog from ${complete.toISOString()}: ${String(err)}`);
      }
    }
    // A failed incremental sync skips its own curate step; apply it regardless.
    await curate();
    if ((await discover()) === "failed") console.warn("Tool discovery failed; previous tool lists are kept");
    await stats();
  } finally {
    await lock.query("select pg_advisory_unlock($1)", [CATALOG_SYNC_LOCK]).catch(() => undefined);
    lock.release();
  }
}

async function loadFixture() {
  const url = databaseUrl() ?? "";
  if (!isLocalDatabaseUrl(url)) throw new Error("Refusing to load synthetic fixtures into a non-local database");
  const path = args[1];
  if (!path) throw new Error("Usage: catalog load-fixture PATH");
  await prepare();
  const fixture = JSON.parse(readFileSync(path, "utf8")) as {
    observedAt: string;
    servers: unknown[];
    tools: Record<string, { protocolVersion: string; endpoint: string; tools: unknown[] }>;
  };
  await resetLocalCatalog();
  const runId = await startRun("test_fixture", "fixture", { path });
  const entries = fixture.servers.map((raw) => {
    const parsed = parseEntry(raw);
    if (!parsed.ok) throw new Error(`Invalid fixture server ${parsed.name}: ${parsed.reason}`);
    return parsed.entry;
  });
  const observedAt = new Date(fixture.observedAt);
  const written = await upsertServers(dedupeLatest(entries).map(normalizeEntry), "test_fixture", observedAt);
  let tools = 0;
  for (const [server, data] of Object.entries(fixture.tools)) {
    const { normalizeTool } = await import("./catalog/discover");
    const normalized = data.tools.map((t) => normalizeTool(t as Parameters<typeof normalizeTool>[0]));
    const ok = normalized.filter((t): t is Exclude<typeof t, { rejected: string }> => !("rejected" in t));
    const version = (await query<{ version: string }>("select version from servers where name = $1", [server]))[0];
    if (!version) throw new Error(`Fixture tools reference unknown server ${server}`);
    tools += await replaceServerTools(
      server,
      version.version,
      {
        endpoint: data.endpoint,
        protocolVersion: data.protocolVersion,
        serverReportedVersion: null,
        tools: ok,
        rejected: [],
      },
      "test_fixture",
      observedAt,
    );
  }
  await finishRun(runId, "succeeded", { pages: 1, seen: entries.length, written: written + tools, rejected: 0 });
  console.log(`Loaded fixture: ${written} servers, ${tools} tools`);
}

async function stats() {
  const [totals] = await query<Record<string, string>>(`select
      count(*) filter (where status = 'active') as active,
      count(*) filter (where status = 'deprecated') as deprecated,
      count(*) filter (where status = 'deleted') as deleted,
      count(*) filter (where status = 'active' and has_remote) as remote,
      count(*) filter (where status = 'active' and credentials_declared) as credentials,
      pg_size_pretty(pg_total_relation_size('servers')) as servers_size
    from servers`);
  const [toolCount] = await query<{ n: string }>("select count(*) as n from tools");
  const caps = await query<{ capability: string; n: string }>(
    `select capability, count(*) as n from server_capabilities sc join servers s on s.name = sc.server_name
     where s.status = 'active' group by capability order by count(*) desc`,
  );
  const runs = await query<Record<string, unknown>>(
    "select id, source_id, mode, status, started_at, records_written, records_rejected from ingestion_runs order by id desc limit 5",
  );
  const [db] = await query<{ size: string }>("select pg_size_pretty(pg_database_size(current_database())) as size");
  console.log({ ...totals, tools: toolCount.n, databaseSize: db.size });
  console.table(caps);
  console.table(runs);
}

const commands: Record<string, () => Promise<void>> = {
  migrate: async () => {
    const r = await migrate();
    console.log(`Applied: ${r.applied.join(", ") || "none"}; already applied: ${r.alreadyApplied.length}`);
  },
  sync: syncCommand,
  discover: discoverCommand,
  curate: async () => {
    await prepare();
    await curate();
  },
  "load-fixture": loadFixture,
  stats,
  "deploy-sync": deploySync,
};

const command = commands[args[0] ?? ""];
if (!command) {
  console.error(`Usage: catalog <${Object.keys(commands).join("|")}>`);
  process.exit(2);
}
command()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
