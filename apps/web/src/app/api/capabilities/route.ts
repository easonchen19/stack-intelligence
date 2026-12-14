import { connection } from "next/server";
import { listCapabilityStats } from "@/server/catalog/queries";
import { isDatabaseConfigured } from "@/server/db/client";
import { problem } from "@/server/builder/api";

/** GET /api/capabilities — the capability taxonomy with catalog counts. */
export async function GET() {
  await connection();
  if (!isDatabaseConfigured()) return problem(503, "The catalog is not connected in this environment");
  const capabilities = await listCapabilityStats();
  return Response.json(
    {
      dataClass: "registry_metadata",
      note: "Server counts include keyword matches on registry descriptions; functional similarity does not mean tools are interchangeable.",
      capabilities,
    },
    { headers: { "cache-control": "public, max-age=300" } },
  );
}
