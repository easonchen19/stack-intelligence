import { isIP } from "node:net";

/**
 * Tool discovery policy (SSRF protection).
 *
 * Discovery calls `initialize` + `tools/list` on remote MCP endpoints. It only
 * ever contacts the exact endpoints approved below: never a URL taken from the
 * registry, a user, or an upstream response. Every approved endpoint is
 * published in the Official MCP Registry by the provider's own namespace and
 * declares no required headers, so discovery sends no credentials.
 *
 * Adding an endpoint is a reviewed code change. Record why it is approved.
 */

export interface ApprovedEndpoint {
  /** Registry server name the tools belong to. */
  server: string;
  /** Exact https URL, as listed in the registry's `remotes`. */
  url: string;
  reason: string;
  approvedOn: string;
}

export const APPROVED_ENDPOINTS: readonly ApprovedEndpoint[] = [
  {
    server: "ai.exa/exa",
    url: "https://mcp.exa.ai/mcp",
    reason: "Pilot-study provider (web research). Provider namespace; registry declares no headers.",
    approvedOn: "2026-12-13",
  },
];

export type PolicyResult = { ok: true; url: URL } | { ok: false; reason: string };

/** An URL is allowed only if it equals an approved endpoint exactly (origin + path, no query). */
export function checkEndpoint(raw: string, approved: readonly { url: string }[] = APPROVED_ENDPOINTS): PolicyResult {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "not a valid URL" };
  }
  if (url.protocol !== "https:") return { ok: false, reason: "only https is allowed" };
  if (url.username || url.password) return { ok: false, reason: "credentials in URL are not allowed" };
  if (url.port && url.port !== "443") return { ok: false, reason: "only the default https port is allowed" };
  if (isIP(url.hostname.replace(/^\[|\]$/g, ""))) return { ok: false, reason: "IP-literal hosts are not allowed" };
  const match = approved.some((a) => {
    const allowed = new URL(a.url);
    return allowed.origin === url.origin && allowed.pathname === url.pathname && url.search === "";
  });
  return match ? { ok: true, url } : { ok: false, reason: "endpoint is not on the approved list" };
}

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const V4_BLOCKED: readonly [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

/** True for loopback, private, link-local, CGNAT, multicast, documentation and reserved ranges. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "").toLowerCase();
  const family = isIP(ip);
  if (family === 4) {
    const value = ipv4ToInt(ip);
    return V4_BLOCKED.some(([base, bits]) => {
      const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
      return (value & mask) === (ipv4ToInt(base) & mask);
    });
  }
  if (family === 6) {
    if (ip === "::" || ip === "::1") return true;
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    const first = parseInt(ip.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    if (ip.startsWith("2001:db8:") || ip.startsWith("64:ff9b:")) return true; // documentation, NAT64
    return false;
  }
  return true; // not an IP: refuse
}
