import { connection } from "next/server";
import { recommend } from "@/server/builder/recommend";
import { BuilderInput, problem, readJson, serializeRecommendation, stateFromInput } from "@/server/builder/api";
import { checkRateLimit, clientKey, LIMITS } from "@/server/rate-limit";
import { isDatabaseConfigured } from "@/server/db/client";

/** POST /api/recommendations — objective (+ optional adjustments) → explained candidate stack. */
export async function POST(request: Request) {
  await connection();
  if (!isDatabaseConfigured()) return problem(503, "The catalog is not connected in this environment");
  const limit = await checkRateLimit(LIMITS.recommend, clientKey(request.headers));
  if (!limit.ok) return problem(429, "Too many requests", { "retry-after": String(limit.retryAfter) });
  const body = await readJson(request, BuilderInput);
  if (!body.ok) return body.response;
  const rec = await recommend(stateFromInput(body.data));
  return Response.json(serializeRecommendation(rec), { headers: { "cache-control": "no-store" } });
}
