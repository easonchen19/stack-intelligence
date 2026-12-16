"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CONSENT_EVENT, readConsent, writeConsent, type AnalyticsConsent } from "@/lib/consent";
import {
  FIRST_SEEN_KEY,
  mixpanelAskable,
  mixpanelConfigured,
  mpTrack,
  startMixpanel,
  stopMixpanel,
  syncReplay,
} from "@/lib/mixpanel";
import { landingProps, type MixpanelEventSpec } from "@/lib/mixpanel-events";

/** The choice made on this page, so it holds here even when storage is blocked. */
let pageChoice: AnalyticsConsent | undefined;

function subscribeConsent(onChange: () => void) {
  const handler = (e: Event) => {
    pageChoice = (e as CustomEvent<AnalyticsConsent>).detail;
    onChange();
  };
  window.addEventListener(CONSENT_EVENT, handler);
  return () => window.removeEventListener(CONSENT_EVENT, handler);
}

// DNT/GPC or no token: never asked, never loaded.
const consentSnapshot = (): AnalyticsConsent | null => (mixpanelAskable() ? (pageChoice ?? readConsent()) : "denied");
const serverConsentSnapshot = () => undefined;

/** undefined: not known yet (server render and hydration), so nothing is shown. */
function useConsent(): AnalyticsConsent | null | undefined {
  return useSyncExternalStore<AnalyticsConsent | null | undefined>(
    subscribeConsent,
    consentSnapshot,
    serverConsentSnapshot,
  );
}

/**
 * Root-layout companion for Mixpanel (rendered only when a token is
 * configured): asks once, loads Mixpanel only after "Allow", and starts or
 * stops Session Replay as the visitor moves between pages.
 */
export function MixpanelConsent() {
  const choice = useConsent();
  const pathname = usePathname();
  const previous = useRef<AnalyticsConsent | null | undefined>(undefined);

  useEffect(() => {
    if (choice === "granted") startMixpanel();
    // Only a change of mind clears storage, not every page view of someone who declined long ago.
    if (choice === "denied" && previous.current !== undefined && previous.current !== "denied") stopMixpanel();
    previous.current = choice;
  }, [choice]);

  useEffect(() => {
    syncReplay();
  }, [pathname]);

  if (choice !== null) return null;
  return (
    <section
      aria-label="Analytics choice"
      data-testid="consent-banner"
      className="fixed inset-x-2 bottom-2 z-50 flex flex-col gap-2.5 rounded-lg border border-border bg-surface p-3 text-sm shadow-lg sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-md sm:gap-3 sm:p-4"
    >
      <p className="leading-relaxed text-text-muted">
        <strong className="font-medium text-text">Allow product analytics?</strong>{" "}
        {/* Shorter on phones, so the banner doesn't cover the hero. */}
        <span className="hidden sm:inline">
          We&apos;d use Mixpanel to see which pages and product steps help people, and to replay visits with all text
          and inputs hidden.{" "}
        </span>
        <span className="sm:hidden">Mixpanel, with replays that hide all text and inputs.</span> What you type is never
        sent.{" "}
        <Link href="/privacy#product-analytics" className="font-medium text-accent-text underline underline-offset-2">
          Details
        </Link>
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" className="flex-1" onClick={() => writeConsent("granted")}>
          Allow
        </Button>
        <Button size="sm" variant="secondary" className="flex-1" onClick={() => writeConsent("denied")}>
          Decline
        </Button>
      </div>
    </section>
  );
}

/** The visitor's current choice, changeable at any time (privacy notice). */
export function AnalyticsChoice() {
  const choice = useConsent();
  const changedHere = useRef(false);
  if (!mixpanelConfigured()) {
    return <p>Product analytics isn&apos;t enabled on this deployment, so there is nothing to choose.</p>;
  }
  if (choice === undefined) return null;
  const allow = () => {
    // Withdrawing switched Mixpanel off for this page; allowing again needs a fresh page.
    const reload = changedHere.current;
    writeConsent("granted");
    if (reload) location.reload();
  };
  const decline = () => {
    changedHere.current = true;
    writeConsent("denied");
  };
  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-4"
      data-testid="analytics-choice"
    >
      <p className="text-text">
        Your choice in this browser:{" "}
        <strong data-testid="analytics-choice-state">
          {choice === "granted" ? "allowed" : choice === "denied" ? "declined" : "not chosen yet"}
        </strong>
        {!mixpanelAskable() && " (your browser sends Do Not Track or Global Privacy Control, so nothing is sent)"}
      </p>
      {mixpanelAskable() && (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={allow} disabled={choice === "granted"}>
            Allow
          </Button>
          <Button size="sm" variant="secondary" onClick={decline} disabled={choice === "denied"}>
            Decline
          </Button>
        </div>
      )}
    </div>
  );
}

/** Sends server-computed plan events once when the page that renders it is shown. Renders nothing. */
export function MixpanelEvents({ events }: { events: MixpanelEventSpec[] }) {
  const serialized = JSON.stringify(events);
  useEffect(() => {
    for (const e of JSON.parse(serialized) as MixpanelEventSpec[]) mpTrack(e.name, e.props);
  }, [serialized]);
  return null;
}

/** A download link that also sends one plan event when clicked. */
export function TrackedDownload({
  href,
  className,
  event,
  children,
}: {
  href: string;
  className?: string;
  event: MixpanelEventSpec;
  children: ReactNode;
}) {
  return (
    <a href={href} className={className} download onClick={() => mpTrack(event.name, event.props)}>
      {children}
    </a>
  );
}

/** landing_viewed, with acquisition source, campaign and new/returning worked out in the browser. */
export function LandingViewed() {
  useEffect(() => {
    if (!mixpanelAskable()) return;
    const params = new URLSearchParams(location.search);
    let referrerHost: string | undefined;
    try {
      const host = document.referrer ? new URL(document.referrer).hostname : "";
      referrerHost = host && host !== location.hostname ? host : undefined;
    } catch {
      referrerHost = undefined;
    }
    let returning = false;
    try {
      returning = localStorage.getItem(FIRST_SEEN_KEY) !== null;
    } catch {
      returning = false;
    }
    mpTrack(
      "landing_viewed",
      landingProps({
        utmSource: params.get("utm_source") ?? undefined,
        utmCampaign: params.get("utm_campaign") ?? undefined,
        referrerHost,
        returning,
      }),
    );
  }, []);
  return null;
}
