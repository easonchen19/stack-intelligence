import { connection } from "next/server";
import { problem } from "@/server/builder/api";
import { getStack } from "@/server/builder/stacks";
import { isDatabaseConfigured } from "@/server/db/client";

/** GET /api/stacks/:id/manifest — the manifest as a downloadable JSON file. */
export async function GET(_request: Request, ctx: RouteContext<"/api/stacks/[id]/manifest">) {
  await connection();
  if (!isDatabaseConfigured()) return problem(503, "The catalog is not connected in this environment");
  const { id } = await ctx.params;
  const stack = await getStack(id);
  if (!stack) return problem(404, "Stack not found");
  return new Response(`${JSON.stringify(stack.manifest, null, 2)}\n`, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${id}-r${stack.manifest.revision}.json"`,
      "cache-control": "no-store",
    },
  });
}
