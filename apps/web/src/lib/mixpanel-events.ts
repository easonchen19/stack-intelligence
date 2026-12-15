/**
 * Mixpanel tracking plan: event names and the properties each one carries.
 * Pure functions, so every property can be unit-tested without a browser.
 * Browser-safe (no contracts import); the builder and saved-stack events are
 * built server-side in src/builder/mixpanel.ts.
 *
 * Rules (docs/DATA_CONTRACTS.md, "Product analytics"):
 * - Never the objective text, form free text, server or tool names, or email
 *   addresses. Counts, enums and the email *domain* only.
 * - A property with no source of truth is omitted, never sent as "unknown",
 *   "", null, 0 or -1.
 */
export type MixpanelEventName =
  | "landing_viewed"
  | "early_access_requested"
  | "agent_job_started"
  | "agent_job_defined"
  | "capability_matching_ran"
  | "stack_composed"
  | "stack_exported_or_ready_for_benchmark";

export type MixpanelProps = Record<string, string | number | boolean | string[]>;
export type MixpanelEventSpec = { name: MixpanelEventName; props: MixpanelProps };

/** Mixpanel's date type: ISO 8601 in UTC, without milliseconds or zone suffix. */
export function utcTimestamp(date = new Date()): string {
  return date.toISOString().slice(0, 19);
}

/** A 0-1 ratio rounded to three decimals. */
export const ratio = (part: number, whole: number) => Math.round((part / whole) * 1000) / 1000;

// ---------------------------------------------------------------- acquisition

const REFERRER_SOURCES: ReadonlyArray<readonly [RegExp, string]> = [
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, "x"],
  [/(^|\.)github\.com$/, "github"],
  [/(^|\.)news\.ycombinator\.com$/, "hacker_news"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
];

/** utm_source when the link had one; else a known referring site; else "referral" or "direct". */
export function acquisitionSource(utmSource: string | undefined, referrerHost: string | undefined): string {
  const tagged = utmSource?.trim().toLowerCase();
  if (tagged) return tagged.slice(0, 100);
  if (!referrerHost) return "direct";
  const host = referrerHost.toLowerCase();
  return REFERRER_SOURCES.find(([pattern]) => pattern.test(host))?.[1] ?? "referral";
}

export function landingProps(input: {
  utmSource?: string;
  utmCampaign?: string;
  referrerHost?: string;
  returning: boolean;
}): MixpanelProps {
  const campaign = input.utmCampaign?.trim().slice(0, 100);
  return {
    source: acquisitionSource(input.utmSource, input.referrerHost),
    ...(campaign ? { campaign } : {}),
    visitor_type: input.returning ? "returning" : "new",
  };
}

// --------------------------------------------------------------- early access

/** The early-access form's roles (packages/contracts EarlyAccessSignup.role; a test keeps them equal). */
export const SIGNUP_ROLES = ["agent_builder", "ai_engineer", "founder", "mcp_publisher", "devrel", "other"] as const;

const DOMAIN = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/;

/** The email's domain only (never the address) and the role exactly as chosen. company_size_band: no source. */
export function earlyAccessProps(email: string, role: string): MixpanelProps {
  const at = email.trim().lastIndexOf("@");
  const domain =
    at > 0
      ? email
          .trim()
          .slice(at + 1)
          .toLowerCase()
      : "";
  return {
    ...(DOMAIN.test(domain) ? { email_domain: domain } : {}),
    ...((SIGNUP_ROLES as readonly string[]).includes(role) ? { role } : {}),
  };
}

// --------------------------------------------------------------------- replay

const NO_REPLAY_PATHS = ["/builder", "/stacks"];

/**
 * Session Replay runs only where the address can't hold what a visitor typed:
 * never in the builder or on saved stacks (their addresses and links carry the
 * objective), and never with a query string other than campaign tags (search).
 */
export function replayAllowed(pathname: string, search: string): boolean {
  if (NO_REPLAY_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false;
  for (const key of new URLSearchParams(search).keys()) if (!key.startsWith("utm_")) return false;
  return true;
}
