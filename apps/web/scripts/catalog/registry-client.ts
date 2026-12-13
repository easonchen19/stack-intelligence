import { REGISTRY_ORIGIN, RegistryPage } from "../../src/catalog/registry";

/**
 * Read-only client for the Official MCP Registry list endpoint.
 *
 * - One fixed, approved origin; no caller-supplied hosts.
 * - Sequential pages with a delay, bounded retries with exponential backoff on
 *   429/5xx and network errors, a per-request timeout, and no redirects.
 */

export const USER_AGENT = "StackIntelligenceCatalog/0.1";
const PAGE_LIMIT = 100;

export interface ListOptions {
  updatedSince?: Date;
  delayMs?: number;
  maxPages?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function listUrl(cursor?: string, updatedSince?: Date): string {
  const url = new URL("/v0/servers", REGISTRY_ORIGIN);
  url.searchParams.set("version", "latest");
  url.searchParams.set("limit", String(PAGE_LIMIT));
  if (updatedSince) url.searchParams.set("updated_since", updatedSince.toISOString());
  if (cursor) url.searchParams.set("cursor", cursor);
  return url.toString();
}

export async function fetchPage(url: string, opts: ListOptions = {}): Promise<RegistryPage> {
  const doFetch = opts.fetchImpl ?? fetch;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await doFetch(url, {
        headers: { accept: "application/json", "user-agent": USER_AGENT },
        redirect: "error",
        signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status} from registry`);
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} from registry`), { fatal: true });
      return RegistryPage.parse(await res.json());
    } catch (err) {
      if ((err as { fatal?: boolean }).fatal || attempt >= 5) throw err;
      await sleep(Math.min(30_000, 1_000 * 2 ** attempt));
    }
  }
}

/** Yields every page of latest server versions. Throws rather than stopping silently. */
export async function* listPages(opts: ListOptions = {}): AsyncGenerator<RegistryPage> {
  const maxPages = opts.maxPages ?? 5_000;
  let cursor: string | undefined;
  for (let page = 0; ; page++) {
    if (page >= maxPages) throw new Error(`Stopped after ${maxPages} pages (limit); run is incomplete`);
    const result = await fetchPage(listUrl(cursor, opts.updatedSince), opts);
    yield result;
    cursor = result.metadata.nextCursor ?? undefined;
    if (!cursor) return;
    await sleep(opts.delayMs ?? 200);
  }
}
