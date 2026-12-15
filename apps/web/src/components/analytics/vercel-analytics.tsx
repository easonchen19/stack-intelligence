"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { optedOut } from "@/lib/analytics";
import { redactAnalyticsUrl } from "@/lib/analytics-redact";

/** Applies our opt-out and URL redaction to any Vercel analytics event. */
function scrub<E extends { url: string }>(event: E): E | null {
  if (optedOut()) return null;
  const url = redactAnalyticsUrl(event.url);
  return url ? { ...event, url } : null;
}

/**
 * Vercel Web Analytics (page views) and Speed Insights (Core Web Vitals).
 * Nothing is sent when the browser sends Do Not Track or Global Privacy
 * Control; otherwise query strings and stack IDs are removed first (see
 * analytics-redact.ts). Both scripts load from this site's own origin.
 */
export function VercelAnalytics() {
  return (
    <>
      <Analytics beforeSend={scrub} />
      <SpeedInsights beforeSend={scrub} />
    </>
  );
}
