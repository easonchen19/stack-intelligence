import { connection } from "next/server";
import { BuilderInput, problem, readJson, stateFromInput } from "@/server/builder/api";
import { getStack, updateStack } from "@/server/builder/stacks";
import { PREVIEW_WRITES_MESSAGE, previewWritesBlocked } from "@/server/preview-writes";
import { checkRateLimit, clientKey, LIMITS, writesAvailable } from "@/server/rate-limit";
import { isDatabaseConfigured } from "@/server/db/client";

/** GET /api/stacks/:id — the saved manifest (anyone with the id can read it). */
export async function GET(_request: Request, ctx: RouteContext<"/api/stacks/[id]">) {
  await connection();
  if (!isDatabaseConfigured()) return problem(503, "The catalog is not connected in this environment");
  const { id } = await ctx.params;
  const stack = await getStack(id);
  if (!stack) return problem(404, "Stack not found");
  return Response.json(
    { manifest: stack.manifest, builderUrl: `/builder?${stack.builderQuery}` },
    { headers: { "cache-control": "no-store" } },
  );
}

/** PATCH /api/stacks/:id — new revision. Requires `Authorization: Bearer <edit token>`. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/stacks/[id]">) {
  await connection();
  if (!writesAvailable()) return problem(503, "The catalog is not connected in this environment");
  if (previewWritesBlocked()) return problem(503, PREVIEW_WRITES_MESSAGE);
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return problem(401, "Send the stack's edit token as a Bearer token", { "www-authenticate": "Bearer" });
  const limit = await checkRateLimit(LIMITS.saveStack, clientKey(request.headers));
  if (!limit.ok) return problem(429, "Too many requests", { "retry-after": String(limit.retryAfter) });
  const body = await readJson(request, BuilderInput);
  if (!body.ok) return body.response;
  const { id } = await ctx.params;
  const result = await updateStack(id, token, stateFromInput(body.data), body.data.name);
  if (!result.ok) return problem(result.status, result.error);
  return Response.json(
    { id: result.id, revision: result.revision, manifest: result.manifest },
    { headers: { "cache-control": "no-store" } },
  );
}
