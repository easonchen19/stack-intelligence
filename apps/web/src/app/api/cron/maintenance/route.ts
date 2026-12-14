import { connection } from "next/server";
import { isDatabaseConfigured } from "@/server/db/client";
import { cronAuthorized, pruneRetention, refreshCatalog } from "@/server/maintenance";

// An incremental registry sync takes seconds; leave room for a slow registry.
export const maxDuration = 300;

/**
 * GET /api/cron/maintenance: run by Vercel Cron once a day (apps/web/vercel.json).
 * Vercel sends `Authorization: Bearer $CRON_SECRET`; anything else gets 401,
 * and without a configured secret the job never runs.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "no-store" } });
  }
  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "no database configured" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  const started = Date.now();
  const retention = await pruneRetention();
  const catalog = await refreshCatalog();
  const body = { retention, catalog, durationMs: Date.now() - started };
  console.log("maintenance:", JSON.stringify(body));
  return Response.json(body, {
    status: catalog.status === "failed" ? 500 : 200,
    headers: { "cache-control": "no-store" },
  });
}
