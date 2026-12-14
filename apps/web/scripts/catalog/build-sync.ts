/**
 * Decides whether a build should load the catalog into the database.
 *
 * The production database's connection string exists only inside Vercel (the
 * Neon integration stores it as a sensitive variable), so the catalog is loaded
 * by the production build itself: `catalog deploy-sync` runs before `next build`.
 *
 * - Only production builds with SI_CATALOG_ON_BUILD=1 touch the database.
 *   Preview builds, CI and local builds skip.
 * - With the flag on and no database URL, the build fails: that is a
 *   misconfiguration, not something to ship around.
 */

export type BuildSyncGate = { run: true; databaseUrl: string } | { run: false; reason: string };

export function buildSyncGate(env: Record<string, string | undefined>): BuildSyncGate {
  if (env.VERCEL_ENV !== "production") return { run: false, reason: "not a Vercel production build" };
  if (env.SI_CATALOG_ON_BUILD !== "1") return { run: false, reason: "SI_CATALOG_ON_BUILD is not 1" };
  // Prefer the direct connection: migrations and the advisory lock need a real
  // session, which a transaction-mode pooler does not guarantee.
  const databaseUrl = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL || env.POSTGRES_URL;
  if (!databaseUrl) throw new Error("SI_CATALOG_ON_BUILD=1 but no database URL is configured for this build");
  return { run: true, databaseUrl };
}

// Shared with the daily maintenance job, so a build and the job never sync at once.
export { CATALOG_SYNC_LOCK } from "../../src/server/catalog/sync";
