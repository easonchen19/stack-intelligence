import { ClientEventBody, optedOut, saveGrowthEvent, toGrowthEvent } from "@/server/growth/events";
import { previewWritesBlocked } from "@/server/preview-writes";
import { checkRateLimit, clientKey, LIMITS, writesAvailable } from "@/server/rate-limit";

const MAX_BYTES = 2048;
const noContent = () => new Response(null, { status: 204 });

/** Browsers send Origin on POST; anything from another site is refused. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/**
 * POST /api/events: funnel events from this site's own pages (sendBeacon).
 * Same-origin only, 2 KB, strict schema, rate limited. Opted-out requests
 * (DNT / Global Privacy Control) get 204 and nothing is stored.
 */
export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return Response.json({ error: "cross_origin" }, { status: 403 });
  if (optedOut(request.headers) || !writesAvailable() || previewWritesBlocked()) return noContent();
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return Response.json({ error: "too_large" }, { status: 413 });
  }
  const raw = await request.text();
  if (raw.length > MAX_BYTES) return Response.json({ error: "too_large" }, { status: 413 });

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const body = ClientEventBody.safeParse(json);
  if (!body.success) return Response.json({ error: "invalid_event" }, { status: 400 });
  const event = toGrowthEvent(body.data, request.headers);
  if (!event) return Response.json({ error: "invalid_event" }, { status: 400 });

  try {
    const limit = await checkRateLimit(LIMITS.events, clientKey(request.headers));
    if (!limit.ok)
      return Response.json(
        { error: "rate_limited" },
        { status: 429, headers: { "retry-after": String(limit.retryAfter) } },
      );
    await saveGrowthEvent(event, body.data.referrer ?? null);
  } catch (err) {
    console.error("events: save failed", err instanceof Error ? err.message : "unknown error");
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  return noContent();
}
