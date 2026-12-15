/**
 * The visitor's choice about optional product analytics (Mixpanel). Stored in
 * this browser's local storage only; storing the choice itself needs no
 * consent. Unset means "not asked yet": nothing optional loads until "granted".
 */
export type AnalyticsConsent = "granted" | "denied";

export const CONSENT_KEY = "optivio_analytics_consent";
export const CONSENT_EVENT = "optivio:analytics-consent";

export function readConsent(): AnalyticsConsent | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { choice?: unknown };
    return parsed.choice === "granted" || parsed.choice === "denied" ? parsed.choice : null;
  } catch {
    return null;
  }
}

export function writeConsent(choice: AnalyticsConsent): void {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, v: 1, at: new Date().toISOString() }));
  } catch {
    // Storage blocked: the choice holds for this page only.
  }
  window.dispatchEvent(new CustomEvent<AnalyticsConsent>(CONSENT_EVENT, { detail: choice }));
}
