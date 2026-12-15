import { connection } from "next/server";
import { BuilderInput, problem, readJson, stateFromInput } from "@/server/builder/api";
import { createStack } from "@/server/builder/stacks";
import { PREVIEW_WRITES_MESSAGE, previewWritesBlocked } from "@/server/preview-writes";
import { checkRateLimit, clientKey, LIMITS, writesAvailable } from "@/server/rate-limit";

/**
 * POST /api/stacks — save a stack. The manifest is recomputed on the server
 * from the given builder state. The response carries the edit token once; it
 * is needed for PATCH and is never shown again.
 */
export async function POST(request: Request) {
  await connection();
  if (!writesAvailable()) return problem(503, "The catalog is not connected in this environment");
  if (previewWritesBlocked()) return problem(503, PREVIEW_WRITES_MESSAGE);
  const limit = await checkRateLimit(LIMITS.saveStack, clientKey(request.headers));
  if (!limit.ok) return problem(429, "Too many requests", { "retry-after": String(limit.retryAfter) });
  const body = await readJson(request, BuilderInput);
  if (!body.ok) return body.response;
  const result = await createStack(stateFromInput(body.data), body.data.name);
  if (!result.ok) return problem(result.status, result.error);
  return Response.json(
    {
      id: result.id,
      revision: result.revision,
      url: `/stacks/${result.id}`,
      editToken: result.editToken,
      manifest: result.manifest,
    },
    { status: 201, headers: { "cache-control": "no-store" } },
  );
}
