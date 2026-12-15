/**
 * Page-view URL redaction for Vercel Web Analytics.
 *
 * Query strings can carry what a visitor typed (the builder's `intent`, the
 * explorer's search box), so every parameter is dropped except campaign tags
 * (`utm_*`). Saved-stack URLs are shareable capability links, so their IDs are
 * collapsed to `/stacks/[id]`. Internal and API paths are never reported.
 */
const DROPPED_PATH_PREFIXES = ["/api/", "/dev/"];

export function redactAnalyticsUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (DROPPED_PATH_PREFIXES.some((p) => url.pathname.startsWith(p))) return null;

  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (key.toLowerCase().startsWith("utm_")) kept.append(key, value);
  }
  url.search = kept.toString();
  url.hash = "";
  url.username = "";
  url.password = "";

  if (/^\/stacks\/[^/]+/.test(url.pathname)) url.pathname = url.pathname.replace(/^\/stacks\/[^/]+/, "/stacks/[id]");
  return url.toString();
}
