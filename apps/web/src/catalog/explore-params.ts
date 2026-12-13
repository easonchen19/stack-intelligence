import { REGISTRY_NAME_RE } from "@/catalog/registry";
import { getCapability } from "./taxonomy";

/**
 * Explore page URL state. Every filter lives in the query string so results
 * are shareable and work without JavaScript. Parsing is strict: unknown or
 * malformed values are dropped, never passed to queries.
 */

export type ExploreView = "servers" | "tools";
export type ServerSort = "relevance" | "documented" | "updated" | "name";

export interface ExploreParams {
  view: ExploreView;
  q: string;
  cap: string | null;
  conn: "remote" | "local" | null;
  creds: "none" | "declared" | null;
  pub: "domain" | "github" | null;
  ns: string | null;
  observed: boolean;
  deprecated: boolean;
  sort: ServerSort;
  page: number;
}

export const PAGE_SIZE = 24;
export const MAX_PAGE = 400;
const NAMESPACE_RE = /^[a-zA-Z0-9.-]{1,200}$/;

type RawParams = Record<string, string | string[] | undefined>;

const one = (raw: RawParams, key: string): string | undefined => {
  const v = raw[key];
  return Array.isArray(v) ? v[0] : v;
};

function pick<T extends string>(value: string | undefined, allowed: readonly T[]): T | null {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

export function parseExploreParams(raw: RawParams): ExploreParams {
  const q = (one(raw, "q") ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const cap = one(raw, "cap");
  const ns = one(raw, "ns");
  const page = Number.parseInt(one(raw, "page") ?? "1", 10);
  const sort = pick(one(raw, "sort"), ["relevance", "documented", "updated", "name"] as const);
  return {
    view: one(raw, "view") === "tools" ? "tools" : "servers",
    q,
    cap: cap && getCapability(cap) ? cap : null,
    conn: pick(one(raw, "conn"), ["remote", "local"] as const),
    creds: pick(one(raw, "creds"), ["none", "declared"] as const),
    pub: pick(one(raw, "pub"), ["domain", "github"] as const),
    ns: ns && NAMESPACE_RE.test(ns) ? ns : null,
    observed: one(raw, "observed") === "1",
    deprecated: one(raw, "deprecated") === "1",
    sort: sort === "relevance" && !q ? "documented" : (sort ?? (q ? "relevance" : "documented")),
    page: Number.isFinite(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1,
  };
}

/** Builds a canonical /explore URL, omitting defaults. Changing a filter resets the page. */
export function exploreHref(params: ExploreParams, overrides: Partial<ExploreParams> = {}): string {
  const next: ExploreParams = { ...params, ...overrides };
  if (!("page" in overrides)) next.page = 1;
  const search = new URLSearchParams();
  if (next.view === "tools") search.set("view", "tools");
  if (next.q) search.set("q", next.q);
  if (next.cap) search.set("cap", next.cap);
  if (next.view === "servers") {
    if (next.conn) search.set("conn", next.conn);
    if (next.creds) search.set("creds", next.creds);
    if (next.pub) search.set("pub", next.pub);
    if (next.observed) search.set("observed", "1");
    if (next.deprecated) search.set("deprecated", "1");
    const defaultSort = next.q ? "relevance" : "documented";
    if (next.sort !== defaultSort) search.set("sort", next.sort);
  }
  if (next.ns) search.set("ns", next.ns);
  if (next.page > 1) search.set("page", String(next.page));
  const qs = search.toString();
  return qs ? `/explore?${qs}` : "/explore";
}

export function activeFilterCount(p: ExploreParams): number {
  return [p.cap, p.conn, p.creds, p.pub, p.ns, p.observed || null, p.deprecated || null].filter(Boolean).length;
}

/** Route path for a server page: the registry name, segment by segment. */
export function serverHref(name: string): string {
  return `/explore/${name.split("/").map(encodeURIComponent).join("/")}`;
}

export function toolHref(serverName: string, toolName: string): string {
  return `/tools/${serverName.split("/").map(encodeURIComponent).join("/")}/${encodeURIComponent(toolName)}`;
}

export function capabilityHref(slug: string): string {
  return `/capabilities/${slug}`;
}

/** `?add=<namespace>/<server>/<tool>` from a tool page. Returns null when malformed. */
export function parseAdd(raw: string | undefined): { server: string; tool: string } | null {
  if (!raw || raw.length > 400) return null;
  const parts = raw.split("/");
  if (parts.length < 3) return null;
  const server = `${parts[0]}/${parts[1]}`;
  const tool = parts.slice(2).join("/");
  if (!REGISTRY_NAME_RE.test(server) || !/^[A-Za-z0-9_.\-/]{1,128}$/.test(tool)) return null;
  return { server, tool };
}
