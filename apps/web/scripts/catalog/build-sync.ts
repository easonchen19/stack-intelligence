/**
 * Decides whether a build should load the catalog into the database.
 *
 * The production database's connection strings exist only inside Vercel (the
 * Supabase integration stores them as sensitive variables), so the catalog is
 * loaded by the production build itself: `catalog deploy-sync` runs before
 * `next build`.
 *
 * - Only production builds with SI_CATALOG_ON_BUILD=1 touch the database.
 *   Preview builds, CI and local builds skip.
 * - With the flag on and no database URL, the build fails: that is a
 *   misconfiguration, not something to ship around.
 * - When the target is Supabase and the previous database (Neon) is still
 *   connected, the gate also names it, so visitor data can be copied once.
 */

import { isSupabaseUrl, previousDatabaseUrl, resolveDatabaseUrls } from "../../src/server/db/connection";

export type BuildSyncGate = { run: true; databaseUrl: string; copyFrom?: string } | { run: false; reason: string };

export function buildSyncGate(env: Record<string, string | undefined>): BuildSyncGate {
  if (env.VERCEL_ENV !== "production") return { run: false, reason: "not a Vercel production build" };
  if (env.SI_CATALOG_ON_BUILD !== "1") return { run: false, reason: "SI_CATALOG_ON_BUILD is not 1" };
  // Prefer the direct (session) connection: migrations and the advisory lock
  // need a real session, which a transaction-mode pooler does not guarantee.
  const urls = resolveDatabaseUrls(env);
  if (!urls.direct) throw new Error("SI_CATALOG_ON_BUILD=1 but no database URL is configured for this build");
  const previous = urls.source === "supabase" ? previousDatabaseUrl(env) : undefined;
  const copyFrom = previous && !isSupabaseUrl(previous) ? previous : undefined;
  return copyFrom ? { run: true, databaseUrl: urls.direct, copyFrom } : { run: true, databaseUrl: urls.direct };
}

// Shared with the daily maintenance job, so a build and the job never sync at once.
export { CATALOG_SYNC_LOCK } from "../../src/server/catalog/sync";
