import { describe, expect, it } from "vitest";
import { exploreHref, parseExploreParams, serverHref, toolHref, parseAdd } from "./explore-params";

describe("parseExploreParams", () => {
  it("defaults to servers sorted by documentation quality", () => {
    expect(parseExploreParams({})).toMatchObject({ view: "servers", q: "", sort: "documented", page: 1 });
  });

  it("drops unknown and malformed values", () => {
    const p = parseExploreParams({
      cap: "not-a-capability",
      conn: "carrier-pigeon",
      ns: "bad namespace; drop table",
      page: "-4",
      sort: "price",
      view: "admin",
    });
    expect(p).toMatchObject({ cap: null, conn: null, ns: null, page: 1, sort: "documented", view: "servers" });
  });

  it("caps query length and page number, and uses relevance when searching", () => {
    const p = parseExploreParams({ q: `  web   ${"x".repeat(300)}`, page: "99999" });
    expect(p.q.length).toBe(120);
    expect(p.q.startsWith("web x")).toBe(true);
    expect(p).toMatchObject({ page: 400, sort: "relevance" });
  });
});

describe("exploreHref", () => {
  it("round-trips through the parser and omits defaults", () => {
    const p = parseExploreParams({ q: "search", cap: "web-search", conn: "remote", page: "3" });
    const href = exploreHref(p, { page: 3 });
    expect(href).toBe("/explore?q=search&cap=web-search&conn=remote&page=3");
    const back = parseExploreParams(Object.fromEntries(new URL(href, "https://x.test").searchParams));
    expect(back).toEqual(p);
  });

  it("resets the page when a filter changes", () => {
    const p = parseExploreParams({ page: "5" });
    expect(exploreHref(p, { creds: "none" })).toBe("/explore?creds=none");
  });
});

describe("route helpers", () => {
  it("encodes registry and tool names per segment", () => {
    expect(serverHref("ai.exa/exa")).toBe("/explore/ai.exa/exa");
    expect(toolHref("ai.exa/exa", "web_search exa")).toBe("/tools/ai.exa/exa/web_search%20exa");
  });
});

describe("parseAdd", () => {
  it("splits a registry server name from its tool", () => {
    expect(parseAdd("ai.exa/exa/web_search_exa")).toEqual({ server: "ai.exa/exa", tool: "web_search_exa" });
    expect(parseAdd("com.example/srv/ns/tool")).toEqual({ server: "com.example/srv", tool: "ns/tool" });
  });
  it("rejects malformed values", () => {
    for (const bad of [undefined, "", "ai.exa/exa", "a b/c/d", "a/b/<script>", "x".repeat(401)]) {
      expect(parseAdd(bad)).toBeNull();
    }
  });
});
