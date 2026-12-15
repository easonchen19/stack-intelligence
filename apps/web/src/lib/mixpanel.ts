/**
 * Mixpanel product analytics, in the browser only, and only with consent.
 *
 * - Configured by NEXT_PUBLIC_MIXPANEL_TOKEN (set on Vercel Production only),
 *   so development, tests and previews send nothing.
 * - Nothing loads, is stored or is sent before the visitor allows it. Events
 *   raised on the current page before that choice wait in memory and are
 *   sent if the visitor allows, dropped if they decline.
 * - Do Not Track / Global Privacy Control: nothing, and no question.
 * - Every event's page address is redacted like Vercel Analytics' (only utm_*
 *   query parameters kept, stack ids collapsed); the full referrer is dropped.
 * - Session Replay masks all text and inputs, and records only where
 *   replayAllowed() says the address can't hold what a visitor typed.
 */
import type { Mixpanel } from "mixpanel-browser";
import { redactAnalyticsUrl } from "./analytics-redact";
import { optedOut } from "./analytics";
import { readConsent } from "./consent";
import { replayAllowed, utcTimestamp, type MixpanelEventName, type MixpanelProps } from "./mixpanel-events";

const TOKEN = process.env.NEXT_PUBLIC_MIXPANEL_TOKEN ?? "";
/** Set once consent exists and any event was sent: later landing views count as returning. */
export const FIRST_SEEN_KEY = "optivio_first_seen";
const MAX_PENDING = 20;

type Pending = { name: MixpanelEventName; props: MixpanelProps };
const pending: Pending[] = [];
let instance: Promise<Mixpanel> | null = null;

export function mixpanelConfigured(): boolean {
  return TOKEN.length > 0;
}

/** True when this browser can be asked: configured, and not opted out by DNT/GPC. */
export function mixpanelAskable(): boolean {
  return mixpanelConfigured() && typeof window !== "undefined" && !optedOut();
}

function currentUrl(): string {
  return redactAnalyticsUrl(location.href) ?? `${location.origin}${location.pathname}`;
}

/**
 * The SDK resumes an in-progress replay for this tab on every page load, keyed
 * by a tab id in session storage (mp_tab_id_<name>_<token>). On a page where
 * replay isn't allowed, forget that id before init so nothing resumes there.
 */
function forgetRecordingTab(): void {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("mp_tab_id_")) sessionStorage.removeItem(key);
  } catch {
    // No session storage: the SDK can't resume a replay either.
  }
}

function load(): Promise<Mixpanel> {
  instance ??= import("mixpanel-browser").then(({ default: mixpanel }) => {
    if (!replayAllowed(location.pathname, location.search)) forgetRecordingTab();
    mixpanel.init(TOKEN, {
      api_host: "https://api-js.mixpanel.com", // US data residency
      persistence: "localStorage", // no cookies
      autocapture: false,
      track_pageview: false,
      ignore_dnt: false,
      property_blacklist: ["$referrer", "$initial_referrer"],
      // Replays start explicitly on allowed pages (syncReplay), for every consenting visitor.
      record_sessions_percent: 0,
      record_mask_all_text: true,
      record_mask_all_inputs: true,
      record_block_selector: "img, video, audio",
      record_canvas: false,
      record_console: false,
      record_network: false,
    });
    return mixpanel;
  });
  return instance;
}

function send(mixpanel: Mixpanel, event: Pending): void {
  mixpanel.track(event.name, { ...event.props, $current_url: currentUrl() });
  try {
    if (!localStorage.getItem(FIRST_SEEN_KEY)) localStorage.setItem(FIRST_SEEN_KEY, utcTimestamp().slice(0, 10));
  } catch {
    // Storage blocked: every visit counts as new.
  }
}

/** Tracks one plan event. Safe to call anywhere; does nothing on the server or without consent. */
export function mpTrack(name: MixpanelEventName, props: MixpanelProps = {}): void {
  if (!mixpanelAskable()) return;
  const consent = readConsent();
  if (consent === "denied") return;
  const event = { name, props: { ...props, timestamp_utc: utcTimestamp() } };
  if (consent === null) {
    if (pending.length < MAX_PENDING) pending.push(event);
    return;
  }
  void load().then((mixpanel) => send(mixpanel, event));
}

/** Starts or stops Session Replay for the page now shown. Call after consent and on every navigation. */
export function syncReplay(): void {
  if (!instance || readConsent() !== "granted") return;
  void instance.then((mixpanel) => {
    const recording = "$mp_replay_id" in mixpanel.get_session_recording_properties();
    const allowed = replayAllowed(location.pathname, location.search);
    if (allowed && !recording) mixpanel.start_session_recording();
    if (!allowed && recording) mixpanel.stop_session_recording();
  });
}

/** Loads Mixpanel (when consent was given on an earlier visit) and starts replay where allowed. */
export function startMixpanel(): void {
  if (!mixpanelAskable() || readConsent() !== "granted") return;
  const queued = pending.splice(0);
  void load().then((mixpanel) => {
    for (const event of queued) send(mixpanel, event);
    syncReplay();
  });
}

function clearStoredData(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("mp_") || key.startsWith("__mp") || key === FIRST_SEEN_KEY) localStorage.removeItem(key);
    }
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("mp_")) sessionStorage.removeItem(key);
    indexedDB?.deleteDatabase("mixpanelBrowserDb");
  } catch {
    // Storage unavailable: nothing was stored there.
  }
}

/**
 * The visitor declined or withdrew consent: stop recording and tracking on
 * this page (disable() isn't persisted, so allowing again later just works),
 * and remove what Mixpanel stored in this browser. Later pages never load it.
 */
export function stopMixpanel(): void {
  pending.length = 0;
  if (!instance) {
    clearStoredData();
    return;
  }
  void instance.then((mixpanel) => {
    mixpanel.stop_session_recording();
    mixpanel.disable();
    clearStoredData();
  });
}
