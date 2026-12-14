import "server-only";
import { createHash } from "node:crypto";
import { query } from "@/server/db/client";

/**
 * Fixed-window rate limits stored in Postgres (works across serverless
 * instances). Client addresses are hashed with SI_HASH_SALT and never stored.
 */
export interface Limit {
  bucket: string;
  max: number;
  windowSeconds: number;
}

export const LIMITS = {
  recommend: { bucket: "recommend", max: 30, windowSeconds: 60 },
  saveStack: { bucket: "save-stack", max: 20, windowSeconds: 3600 },
  signup: { bucket: "signup", max: 5, windowSeconds: 3600 },
  publisherInquiry: { bucket: "publisher-inquiry", max: 3, windowSeconds: 3600 },
  events: { bucket: "events", max: 120, windowSeconds: 60 },
} satisfies Record<string, Limit>;

export function clientKey(headers: Headers): string {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim() || "unknown";
  const salt = process.env.SI_HASH_SALT ?? "stack-intelligence-dev-salt";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

export async function checkRateLimit(limit: Limit, key: string): Promise<{ ok: boolean; retryAfter: number }> {
  const now = Date.now();
  const windowMs = limit.windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const rows = await query<{ count: number }>(
    `insert into rate_limits (bucket, key_hash, window_start, count) values ($1, $2, $3, 1)
     on conflict (bucket, key_hash, window_start) do update set count = rate_limits.count + 1
     returning count`,
    [limit.bucket, key, windowStart],
  );
  if (Math.random() < 0.02) {
    await query("delete from rate_limits where window_start < now() - interval '1 day'").catch(() => undefined);
  }
  const count = rows[0]?.count ?? 1;
  const retryAfter = Math.ceil((windowStart.getTime() + windowMs - now) / 1000);
  return { ok: count <= limit.max, retryAfter };
}
