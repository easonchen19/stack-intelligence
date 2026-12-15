import "server-only";
import { timingSafeEqual } from "node:crypto";
import { Client } from "pg";
import { query } from "@/server/db/client";
import { pgConnection, resolveDatabaseUrls } from "@/server/db/connection";
import { REGISTRY_SOURCE_ID } from "@/catalog/registry";
import { CATALOG_SYNC_LOCK, syncRegistry, type SyncResult } from "@/server/catalog/sync";
import { lastSuccessfulRun } from "@/server/catalog/writer";

/**
 * Daily maintenance (Vercel cron → /api/cron/maintenance):
 * 1. Retention: delete usage events older than 395 days and rate-limit rows
 *    older than a day, as the privacy notice promises.
 * 2. Catalog freshness: an incremental Official MCP Registry sync, so the
 *    catalog doesn't wait for the next deploy. Skipped if a build is syncing.
 *
 * Tool discovery (contacting MCP servers) is not part of this job; it runs
 * only in production builds.
 */

/**
 * Retention the privacy notice promises. Publisher inquiries are kept "up to
 * 24 months after our last exchange"; there is no exchange log, so they are
 * deleted 24 months after submission, which is never later than promised.
 */
export const RETENTION = { growthEventsDays: 395, rateLimitHours: 24, publisherInquiryMonths: 24 } as const;

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`. Fails closed without a secret. */
export function cronAuthorized(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(authorization);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function pruneRetention(): Promise<{
  growthEvents: number;
  rateLimits: number;
  publisherInquiries: number;
}> {
  const events = await query<{ n: number }>(
    `with d as (delete from growth_events where occurred_at < now() - make_interval(days => $1) returning 1)
     select count(*)::int as n from d`,
    [RETENTION.growthEventsDays],
  );
  const limits = await query<{ n: number }>(
    `with d as (delete from rate_limits where window_start < now() - make_interval(hours => $1) returning 1)
     select count(*)::int as n from d`,
    [RETENTION.rateLimitHours],
  );
  const inquiries = await query<{ n: number }>(
    `with d as (delete from publisher_inquiries where created_at < now() - make_interval(months => $1) returning 1)
     select count(*)::int as n from d`,
    [RETENTION.publisherInquiryMonths],
  );
  return { growthEvents: events[0]?.n ?? 0, rateLimits: limits[0]?.n ?? 0, publisherInquiries: inquiries[0]?.n ?? 0 };
}

export type CatalogRefresh =
  | { status: "synced"; result: Pick<SyncResult, "counts" | "rejections"> }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string };

/**
 * Incremental registry sync under the shared advisory lock. The lock is held
 * on a direct (unpooled) session: a transaction-mode pooler can't keep one.
 */
export async function refreshCatalog(env: Record<string, string | undefined> = process.env): Promise<CatalogRefresh> {
  const direct = resolveDatabaseUrls(env).direct;
  if (!direct) return { status: "skipped", reason: "no database configured" };
  const { connectionString, ssl } = pgConnection(direct);
  const lock = new Client({ connectionString, ssl, connectionTimeoutMillis: 8_000 });
  try {
    await lock.connect();
    const { rows } = await lock.query<{ locked: boolean }>("select pg_try_advisory_lock($1) as locked", [
      CATALOG_SYNC_LOCK,
    ]);
    if (!rows[0]?.locked) return { status: "skipped", reason: "another catalog sync is running" };
    try {
      // The first full load belongs to a production build, which may run for minutes.
      if (!(await lastSuccessfulRun(REGISTRY_SOURCE_ID, ["full"]))) {
        return { status: "skipped", reason: "no complete registry sync yet" };
      }
      const result = await syncRegistry("incremental");
      return { status: "synced", result: { counts: result.counts, rejections: result.rejections.slice(0, 5) } };
    } catch (err) {
      // The run is recorded as failed in ingestion_runs; the previous catalog stays in place.
      return { status: "failed", error: String(err).slice(0, 300) };
    } finally {
      await lock.query("select pg_advisory_unlock($1)", [CATALOG_SYNC_LOCK]).catch(() => undefined);
    }
  } catch (err) {
    // Could not connect or take the lock: report it rather than throw.
    return { status: "failed", error: String(err).slice(0, 300) };
  } finally {
    await lock.end().catch(() => undefined);
  }
}
