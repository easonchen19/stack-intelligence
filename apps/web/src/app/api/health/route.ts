import { connection } from "next/server";
import { isDatabaseConfigured, query } from "@/server/db/client";

/**
 * GET /api/health: readiness for uptime checks. Reports whether the database
 * answers and when the catalog last synced. No secrets, no configuration
 * detail beyond yes/no. 200 when ready; 503 when the database is unreachable,
 * or reachable but not yet migrated (`schema: "missing"`).
 */
export async function GET(): Promise<Response> {
  await connection();
  const headers = { "cache-control": "no-store" };
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null;
  if (!isDatabaseConfigured()) {
    return Response.json(
      { status: "degraded", database: "not_configured", catalogSyncedAt: null, commit },
      { headers },
    );
  }
  try {
    const rows = await query<{ at: Date | null }>(
      `select max(started_at) as at from ingestion_runs
       where source_id = 'official_mcp_registry' and status = 'succeeded'`,
    );
    const at = rows[0]?.at ?? null;
    return Response.json(
      { status: "ok", database: "ok", catalogSyncedAt: at ? new Date(at).toISOString() : null, commit },
      { headers },
    );
  } catch (err) {
    // Connected, but the schema isn't there yet (a new database before its
    // first production build): say so, so it isn't mistaken for an outage.
    if ((err as { code?: string } | null)?.code === "42P01") {
      return Response.json(
        { status: "degraded", database: "ok", schema: "missing", catalogSyncedAt: null, commit },
        { status: 503, headers },
      );
    }
    return Response.json(
      { status: "unavailable", database: "unavailable", catalogSyncedAt: null, commit },
      { status: 503, headers },
    );
  }
}
