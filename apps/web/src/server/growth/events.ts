import "server-only";
import { createHash } from "node:crypto";
import { GrowthEvent, GrowthEventName } from "@stack-intel/contracts";
import { z } from "zod";
import { query } from "@/server/db/client";
import { requireHashSalt } from "@/server/salt";

/**
 * Privacy-aware funnel events (docs/DATA_CONTRACTS.md, "Growth events").
 * - No cookies and no stored addresses: the anonymous id is a salted hash of
 *   (UTC day, address, user agent), so it changes every day.
 * - Do Not Track and Global Privacy Control are honoured: nothing is stored.
 * - Paths only (no query strings), referrer host only, UTM values only;
 *   props pass the contract's confidential-key and secret checks.
 */

/** Events the browser may report. Gateway and workspace events are server-only (Steps 10-11). */
export const CLIENT_EVENTS = [
  "research_viewed",
  "benchmark_compared",
  "intent_submitted",
  "recommendation_generated",
  "stack_customized",
  "publisher_inquiry_submitted",
  "signup_submitted",
] as const satisfies readonly GrowthEventName[];

const HOST_RE = /^(?=.{1,253}$)[a-z0-9-]+(\.[a-z0-9-]+)*$/;
const Campaign = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((v) => !v.includes("@"), "no email-like values");

export const ClientEventBody = z
  .object({
    name: z.enum(CLIENT_EVENTS),
    path: z.string().max(300),
    referrer: z.string().toLowerCase().regex(HOST_RE).optional(),
    campaign: z
      .object({ source: Campaign.optional(), medium: Campaign.optional(), campaign: Campaign.optional() })
      .strict()
      .optional(),
    props: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  })
  .strict();
export type ClientEventBody = z.infer<typeof ClientEventBody>;

/** True when the request asks not to be tracked (DNT or Global Privacy Control). */
export function optedOut(headers: Headers): boolean {
  return headers.get("sec-gpc") === "1" || headers.get("dnt") === "1";
}

export function anonymousId(headers: Headers, now = new Date()): string {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim() || "unknown";
  const ua = (headers.get("user-agent") ?? "").slice(0, 300);
  const salt = requireHashSalt();
  const day = now.toISOString().slice(0, 10);
  return `anon_${createHash("sha256").update(`${salt}:events:${day}:${ip}:${ua}`).digest("hex").slice(0, 20)}`;
}

/** Strip query strings and fragments; keep a plain pathname. */
export function cleanPath(path: string): string | null {
  const p = path.split(/[?#]/)[0] ?? "";
  return /^\/[^?#\s]{0,299}$/.test(p) ? p : null;
}

/** Build a contract-valid event, or null when anything fails validation. */
export function toGrowthEvent(body: ClientEventBody, headers: Headers, now = new Date()): GrowthEvent | null {
  const path = cleanPath(body.path);
  if (!path) return null;
  const parsed = GrowthEvent.safeParse({
    name: body.name,
    occurredAt: now.toISOString(),
    anonymousId: anonymousId(headers, now),
    path,
    ...(body.campaign && Object.keys(body.campaign).length > 0 ? { campaign: body.campaign } : {}),
    props: body.props ?? {},
  });
  return parsed.success ? parsed.data : null;
}

export async function saveGrowthEvent(event: GrowthEvent, referrerHost: string | null): Promise<void> {
  await query(
    `insert into growth_events (name, occurred_at, anonymous_id, path, referrer_host, utm_source, utm_medium, utm_campaign, props)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      event.name,
      event.occurredAt,
      event.anonymousId,
      event.path,
      referrerHost,
      event.campaign?.source ?? null,
      event.campaign?.medium ?? null,
      event.campaign?.campaign ?? null,
      JSON.stringify(event.props),
    ],
  );
  // Retention: 395 days. Cheap opportunistic cleanup, like the rate limiter.
  if (Math.random() < 0.01) {
    await query("delete from growth_events where occurred_at < now() - interval '395 days'").catch(() => undefined);
  }
}
