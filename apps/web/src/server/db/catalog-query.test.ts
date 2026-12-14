import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/server/db/client", () => ({ query: (...args: unknown[]) => query(...args) }));

const { catalogQuery, catalogCacheTtlMs, clearCatalogQueryCache } = await import("./catalog-query");

beforeEach(() => {
  query.mockReset();
  clearCatalogQueryCache();
  vi.useRealTimers();
});

describe("catalogQuery", () => {
  it("shares one database call between identical concurrent queries", async () => {
    let resolve!: (rows: unknown[]) => void;
    query.mockReturnValue(new Promise((r) => (resolve = r)));
    const a = catalogQuery("select 1 where x = $1", [1], 0);
    const b = catalogQuery("select 1 where x = $1", [1], 0);
    resolve([{ n: 1 }]);
    expect(await a).toEqual([{ n: 1 }]);
    expect(await b).toBe(await a);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("keys on parameters as well as text", async () => {
    query.mockImplementation(async (_t: string, p: unknown[]) => [{ p: p[0] }]);
    const [a, b] = await Promise.all([catalogQuery("q $1", [1], 60_000), catalogQuery("q $1", [2], 60_000)]);
    expect(a).toEqual([{ p: 1 }]);
    expect(b).toEqual([{ p: 2 }]);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("reuses settled results within the TTL and refetches after it", async () => {
    vi.useFakeTimers();
    query.mockResolvedValue([{ n: 1 }]);
    await catalogQuery("q", [], 1_000);
    await catalogQuery("q", [], 1_000);
    expect(query).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_001);
    await catalogQuery("q", [], 1_000);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("does not keep settled results when the TTL is 0", async () => {
    query.mockResolvedValue([]);
    await catalogQuery("q", [], 0);
    await Promise.resolve();
    await catalogQuery("q", [], 0);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("never caches failures", async () => {
    query.mockRejectedValueOnce(new Error("out of memory")).mockResolvedValueOnce([{ ok: true }]);
    await expect(catalogQuery("q", [], 60_000)).rejects.toThrow("out of memory");
    expect(await catalogQuery("q", [], 60_000)).toEqual([{ ok: true }]);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("deep-freezes shared rows so callers cannot corrupt the cache", async () => {
    query.mockResolvedValue([{ caps: ["a", "b"] }]);
    const rows = await catalogQuery<{ caps: string[] }>("q", [], 60_000);
    expect(() => (rows as { caps: string[] }[]).push({ caps: [] })).toThrow();
    expect(() => rows[0]!.caps.push("c")).toThrow();
  });
});

describe("catalogCacheTtlMs", () => {
  it("defaults to 60 s in production and 0 elsewhere", () => {
    expect(catalogCacheTtlMs({ NODE_ENV: "production" })).toBe(60_000);
    expect(catalogCacheTtlMs({ NODE_ENV: "test" })).toBe(0);
    expect(catalogCacheTtlMs({ NODE_ENV: "development" })).toBe(0);
  });
  it("honours CATALOG_QUERY_CACHE_MS and rejects bad values", () => {
    expect(catalogCacheTtlMs({ NODE_ENV: "production", CATALOG_QUERY_CACHE_MS: "0" })).toBe(0);
    expect(catalogCacheTtlMs({ NODE_ENV: "test", CATALOG_QUERY_CACHE_MS: "5000" })).toBe(5000);
    expect(catalogCacheTtlMs({ NODE_ENV: "production", CATALOG_QUERY_CACHE_MS: "-1" })).toBe(0);
    expect(catalogCacheTtlMs({ NODE_ENV: "production", CATALOG_QUERY_CACHE_MS: "abc" })).toBe(0);
  });
});
