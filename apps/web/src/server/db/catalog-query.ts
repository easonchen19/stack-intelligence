import type { QueryResultRow } from "pg";
import { query } from "@/server/db/client";

/**
 * Read-only catalog queries, shared within one server instance.
 *
 * The catalog changes only when it syncs (on deploy and in the daily
 * maintenance job), yet every public page reads it. A burst of requests (a
 * scanner hit /explore ~200 times in two minutes on launch day) would
 * otherwise run the same queries hundreds of times against a small database.
 *
 * - Identical queries that are in flight share one database call.
 * - Results are reused for CATALOG_QUERY_CACHE_MS (default 60 s in
 *   production, 0 elsewhere so tests and development always read fresh data).
 * - Failures are never cached.
 * - Rows are deep-frozen because they are shared between requests: code that
 *   tries to modify them throws instead of corrupting the cache.
 *
 * Use this only for public catalog data. Stacks, signups and anything
 * user-specific must call `query` directly.
 */

const MAX_ENTRIES = 500;

type Entry = { at: number; value: Promise<readonly unknown[]> };
const entries = new Map<string, Entry>();
const settled = new WeakSet<Entry>();

export function catalogCacheTtlMs(env: Record<string, string | undefined> = process.env): number {
  const raw = env.CATALOG_QUERY_CACHE_MS;
  if (raw !== undefined && raw.trim() !== "") {
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }
  return env.NODE_ENV === "production" ? 60_000 : 0;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as object)) deepFreeze(v);
  }
  return value;
}

export function catalogQuery<T extends QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
  ttlMs: number = catalogCacheTtlMs(),
): Promise<readonly T[]> {
  const key = `${text}\u0000${JSON.stringify(params)}`;
  const now = Date.now();
  const hit = entries.get(key);
  // In-flight calls are always shared; settled ones only while fresh.
  if (hit && (now - hit.at < ttlMs || !settled.has(hit))) {
    entries.delete(key);
    entries.set(key, hit); // most recently used last
    return hit.value as Promise<readonly T[]>;
  }

  const entry: Entry = { at: now, value: query<T>(text, params).then((rows) => deepFreeze(rows)) };
  entries.set(key, entry);
  entry.value.then(
    () => {
      settled.add(entry);
      if (ttlMs <= 0 && entries.get(key) === entry) entries.delete(key);
    },
    () => {
      if (entries.get(key) === entry) entries.delete(key);
    },
  );
  while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
  return entry.value as Promise<readonly T[]>;
}

/** Test hook. */
export function clearCatalogQueryCache(): void {
  entries.clear();
}
