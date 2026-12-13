import { describe, expect, it } from "vitest";
import { classifyText, serverClassificationText } from "./classify";
import { CAPABILITIES, COMPLEMENTS, complementsOf } from "./taxonomy";

const caps = (text: string) => classifyText(text).map((m) => m.capability);

describe("classifyText", () => {
  it("maps real registry descriptions to capabilities with evidence", () => {
    expect(caps("Official Exa MCP for web search, content fetching, and multi-step research.")).toContain("web-search");
    const firecrawl = classifyText("Search, scrape, and crawl the web.");
    expect(firecrawl.find((m) => m.capability === "web-extraction")?.evidence).toBe("scrape, crawl");
    expect(caps("Find research papers on arXiv and Semantic Scholar")).toContain("academic-research");
  });

  it("matches whole words only", () => {
    expect(caps("Track new laws and regulations")).not.toContain("cloud-infrastructure");
    expect(caps("A linear regression toolkit")).not.toContain("project-management");
    expect(caps("Drag and drop")).not.toContain("vector-search");
  });

  it("uses the readable server name", () => {
    const text = serverClassificationText({
      name: "io.github.brave/brave-search-mcp-server",
      title: null,
      description: "",
    });
    expect(caps(text)).toContain("web-search");
  });
});

describe("taxonomy", () => {
  it("has unique slugs and complements that reference known capabilities", () => {
    const slugs = CAPABILITIES.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const [a, b] of COMPLEMENTS) {
      expect(slugs).toContain(a);
      expect(slugs).toContain(b);
    }
    expect(complementsOf("web-search")).toEqual(expect.arrayContaining(["web-extraction", "browser-automation"]));
  });

  it("compiles every keyword pattern", () => {
    for (const c of CAPABILITIES) for (const k of c.keywords) expect(() => new RegExp(k)).not.toThrow();
  });
});

describe("article handling", () => {
  it("matches 'fetch a web page' as content extraction", () => {
    expect(classifyText("Fetch a web page and extract its main content.").map((m) => m.capability)).toContain(
      "web-extraction",
    );
  });
});

describe("curated mappings", () => {
  it("reference known capabilities", async () => {
    const { CURATED_TOOL_CAPABILITIES } = await import("./curated");
    const slugs = new Set(CAPABILITIES.map((c) => c.slug));
    for (const [key, rows] of Object.entries(CURATED_TOOL_CAPABILITIES)) {
      expect(key).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+\/[A-Za-z0-9_.\-/]+$/);
      for (const row of rows) expect(slugs.has(row.capability), `${key} → ${row.capability}`).toBe(true);
    }
  });
});
