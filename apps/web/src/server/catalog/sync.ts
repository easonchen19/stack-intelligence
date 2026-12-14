import {
  dedupeLatest,
  normalizeEntry,
  parseEntry,
  REGISTRY_SOURCE_ID,
  type RegistryEntry,
} from "../../catalog/registry";
import { listPages } from "./registry-client";
import {
  applyCuratedServerMappings,
  ensureReferenceData,
  finishRun,
  lastSuccessfulRun,
  markUnlisted,
  startRun,
  upsertServers,
  type RunCounts,
} from "./writer";

/**
 * Registry sync shared by the catalog CLI (scripts/catalog.ts, also run by
 * production builds) and the daily maintenance job (/api/cron/maintenance).
 * Every run is recorded in ingestion_runs, including failures. Schema
 * migrations are not run here: callers that may migrate do so first.
 */

export type Log = (line: string) => void;

export interface SyncResult {
  mode: "full" | "incremental";
  partial: boolean;
  counts: RunCounts;
  unlisted: number;
  rejections: string[];
}

/** Arbitrary constant shared by every catalog writer, so two syncs never run at once. */
export const CATALOG_SYNC_LOCK = 7_302_114;

export async function syncRegistry(
  mode: "full" | "incremental",
  opts: { maxPages?: number; log?: Log } = {},
): Promise<SyncResult> {
  const log = opts.log ?? (() => undefined);
  await ensureReferenceData();

  let updatedSince: Date | undefined;
  if (mode === "incremental") {
    const last = await lastSuccessfulRun(REGISTRY_SOURCE_ID, ["full", "incremental"]);
    if (!last) throw new Error("No previous complete sync; run with --full first");
    // Overlap the previous run so entries published during it are not missed.
    updatedSince = new Date(last.getTime() - 15 * 60_000);
  }

  const observedAt = new Date();
  const partial = opts.maxPages !== undefined;
  const runId = await startRun(REGISTRY_SOURCE_ID, mode, {
    updatedSince: updatedSince?.toISOString() ?? null,
    ...(partial ? { maxPages: opts.maxPages, partial: true } : {}),
  });
  const counts: RunCounts = { pages: 0, seen: 0, written: 0, rejected: 0 };
  const rejections: string[] = [];
  let unlisted = 0;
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
      if (counts.pages % 50 === 0) log(`  ${counts.pages} pages, ${counts.written} servers written`);
      if (partial && counts.pages >= opts.maxPages!) break;
    }
    if (mode === "full" && !partial) {
      unlisted = await markUnlisted(REGISTRY_SOURCE_ID, observedAt);
      if (unlisted) log(`Marked ${unlisted} servers no longer listed by the registry as deleted`);
    }
    await finishRun(runId, "succeeded", counts);
  } catch (err) {
    await finishRun(runId, "failed", counts, String(err));
    throw err;
  }
  await curate(log);
  log(
    `Sync ${mode}${partial ? " (partial)" : ""} succeeded: ${counts.pages} pages, ${counts.seen} entries, ` +
      `${counts.written} written, ${counts.rejected} rejected`,
  );
  if (rejections.length) log(`First rejections:\n  ${rejections.join("\n  ")}`);
  return { mode, partial, counts, unlisted, rejections };
}

/** Re-applies the reviewed server → capability mappings. */
export async function curate(log: Log = () => undefined): Promise<{ applied: number; missing: string[] }> {
  const result = await applyCuratedServerMappings();
  log(`Reviewed server mappings: ${result.applied} applied`);
  if (result.missing.length) log(`Reviewed servers not in the catalog (skipped): ${result.missing.join(", ")}`);
  return result;
}
