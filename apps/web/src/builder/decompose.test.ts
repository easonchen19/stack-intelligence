import { describe, expect, it } from "vitest";
import { EXAMPLE_TASKS } from "@/content/home";
import { getCapability } from "@/catalog/taxonomy";
import { decomposeWithRules } from "./decompose";

const caps = (text: string, opts = {}) => decomposeWithRules(text, opts).capabilities.map((c) => c.capability);

describe("decomposeWithRules", () => {
  it("decomposes the homepage placeholder objective", () => {
    const r = decomposeWithRules("An agent that researches companies, extracts pricing, and tracks competitor changes");
    expect(r.capabilities.map((c) => c.capability)).toEqual(
      expect.arrayContaining(["web-search", "web-extraction", "company-intelligence", "database"]),
    );
    expect(r.decomposition.method).toBe("rules");
    expect(r.priority).toBe("quality");
    expect(r.remoteOnly).toBe(true);
  });

  it("cites the phrase behind every capability, and only known capabilities", () => {
    const r = decomposeWithRules("Find papers on arXiv, summarize them and store the results in Postgres");
    for (const c of r.capabilities) {
      expect(getCapability(c.capability)).toBeDefined();
      expect(c.source.kind).toBe("objective");
      if (c.source.kind === "objective") expect(r.objective.toLowerCase()).toContain(c.source.phrase.toLowerCase());
    }
    expect(r.agentHandled.map((a) => a.label)).toContain("Summarization");
    expect(r.writeNeeds.map((w) => w.capability)).toContain("database");
  });

  it("detects page reading, report writing and pull-request writes", () => {
    const r = decomposeWithRules(EXAMPLE_TASKS.find((t) => t.id === "deep-research")!.intent);
    expect(r.capabilities.map((c) => c.capability)).toContain("web-extraction");
    expect(r.agentHandled.map((a) => a.label)).toContain("Writing and drafting");
    const fetches = decomposeWithRules("An agent that searches the web, fetches pages and writes a summary.");
    expect(fetches.capabilities.map((c) => c.capability)).toEqual(["web-search", "web-extraction"]);
    const pr = decomposeWithRules("A coding agent that reads repositories and proposes pull requests");
    expect(pr.writeNeeds.map((w) => w.capability)).toContain("code-hosting");
  });

  it("gives every homepage example at least one capability", () => {
    for (const task of EXAMPLE_TASKS) expect(caps(task.intent).length, task.id).toBeGreaterThan(0);
  });

  it("applies user additions and removals", () => {
    const r = decomposeWithRules("Research companies", { add: ["database", "not-a-capability"], drop: ["web-search"] });
    expect(r.capabilities.map((c) => c.capability)).toEqual(["company-intelligence", "database"]);
    expect(r.capabilities.find((c) => c.capability === "database")?.source).toEqual({ kind: "user" });
    expect(r.suggestions).not.toContain("web-search");
  });

  it("suggests complements without adding them", () => {
    const r = decomposeWithRules("Search the web for news");
    expect(r.capabilities.map((c) => c.capability)).toEqual(["web-search"]);
    expect(r.suggestions).toContain("web-extraction");
  });

  it("infers a priority only when the user has not chosen one", () => {
    expect(decomposeWithRules("A cheap agent that searches the web").priority).toBe("cost");
    expect(decomposeWithRules("A cheap agent that searches the web", { priority: "quality" }).priority).toBe("quality");
  });

  it("matches whole words, not substrings", () => {
    expect(caps("Prepare a thesis")).not.toContain("web-extraction");
    expect(caps("A newsletter about cats")).not.toContain("web-search");
  });

  it("returns no capabilities for an empty objective", () => {
    expect(decomposeWithRules("").capabilities).toEqual([]);
  });
});
