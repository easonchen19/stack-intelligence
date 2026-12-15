/**
 * Browser side of the privacy-aware funnel (server: src/server/growth/events.ts).
 * Sends one small beacon per event to our own /api/events: no cookies, no
 * third parties, nothing when Do Not Track or Global Privacy Control is on.
 * Campaign (utm_*) values from the landing URL are kept for this tab only.
 */
export type TrackableEvent =
  | "research_viewed"
  | "benchmark_compared"
  | "intent_submitted"
  | "recommendation_generated"
  | "stack_customized"
  | "publisher_inquiry_submitted"
  | "signup_submitted";
export type EventProps = Record<string, string | number | boolean>;

const CAMPAIGN_KEY = "si_campaign";
const recent = new Map<string, number>();

/** True when the browser asks not to be tracked (Do Not Track or Global Privacy Control). */
export function optedOut(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

function campaign(): Record<string, string> | undefined {
  try {
    const params = new URLSearchParams(location.search);
    const fresh: Record<string, string> = {};
    for (const key of ["source", "medium", "campaign"] as const) {
      const v = params.get(`utm_${key}`)?.trim().slice(0, 100);
      if (v && !v.includes("@")) fresh[key] = v;
    }
    if (Object.keys(fresh).length > 0) {
      sessionStorage.setItem(CAMPAIGN_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const stored = sessionStorage.getItem(CAMPAIGN_KEY);
    return stored ? (JSON.parse(stored) as Record<string, string>) : undefined;
  } catch {
    return undefined;
  }
}

function referrerHost(): string | undefined {
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : "";
    return host && host !== location.hostname ? host : undefined;
  } catch {
    return undefined;
  }
}

export function track(name: TrackableEvent, props: EventProps = {}): void {
  if (typeof window === "undefined" || optedOut()) return;
  // One event per page view: ignore an identical event within two seconds
  // (React re-runs effects in development).
  const key = `${name}:${location.pathname}${location.search}:${JSON.stringify(props)}`;
  const now = Date.now();
  if (now - (recent.get(key) ?? 0) < 2000) return;
  recent.set(key, now);

  const body = JSON.stringify({ name, path: location.pathname, referrer: referrerHost(), campaign: campaign(), props });
  const sent = navigator.sendBeacon?.("/api/events", new Blob([body], { type: "application/json" }));
  if (!sent) {
    void fetch("/api/events", {
      method: "POST",
      body,
      keepalive: true,
      headers: { "content-type": "application/json" },
    }).catch(() => undefined);
  }
}
