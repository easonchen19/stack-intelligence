import { describe, expect, it } from "vitest";
import { StackManifest } from "@stack-intel/contracts";
import { decomposeWithRules } from "./decompose";
import { compose } from "./engine";
import { buildManifest, stackName } from "./manifest";
import type { Candidate } from "./types";

// Synthetic candidates (example.* names are not real servers).
const base = {
  description: "Synthetic test server",
  version: "1.2.0",
  verification: "domain" as const,
  status: "active",
  hasRemote: true,
  remoteTransports: ["streamable_http"],
  packageRegistries: [],
  credentialsDeclared: false,
  completeness: 3,
  sourceUrl: "https://registry.example/servers",
  toolsDiscoveredAt: null,
};
const search: Candidate = {
  ...base,
  name: "example.search/search",
  title: "Search",
  namespace: "example.search",
  mappings: [{ capability: "web-search", method: "curated", evidence: "test" }],
  tools: [
    { name: "web_search", title: null, description: "", readOnlyHint: true, capabilities: ["web-search"] },
    { name: "fetch_page", title: null, description: "", readOnlyHint: true, capabilities: ["web-extraction"] },
  ],
};
const store: Candidate = {
  ...base,
  name: "example.store/db",
  title: "Store",
  namespace: "example.store",
  mappings: [{ capability: "database", method: "keyword", evidence: "test" }],
  tools: [],
};
const meta = {
  id: "stk_testabcd1234",
  revision: 3,
  createdAt: "2026-12-14T00:00:00.000Z",
  updatedAt: "2026-12-14T01:00:00.000Z",
};

describe("buildManifest", () => {
  const rec = compose({
    requirements: decomposeWithRules("An agent that searches the web and stores results in a database."),
    candidates: [search, store],
  });

  it("produces a valid, read-only manifest with explicit or pending tool selection", () => {
    const m = buildManifest(rec, meta)!;
    expect(StackManifest.safeParse(m).success).toBe(true);
    expect(m.permissions.allowWriteTools).toBe(false);
    expect(m.servers).toEqual([
      expect.objectContaining({
        serverId: "example.search/search",
        toolSelection: "explicit",
        selectedTools: ["web_search"],
      }),
      expect.objectContaining({ serverId: "example.store/db", toolSelection: "pending_discovery", selectedTools: [] }),
    ]);
    expect(m.coverage).toEqual({ required: ["web-search", "database"], optional: [], uncovered: [] });
    expect(m.generatedBy).toEqual({ engine: rec.engine, decomposition: "rules" });
  });

  it("cites evidence for every covered capability, at candidate level only", () => {
    const m = buildManifest(rec, meta)!;
    expect(m.evidence.length).toBe(2);
    expect(m.evidence.every((c) => c.level === "candidate" && c.refs.length > 0)).toBe(true);
  });

  it("returns null when there is nothing to save", () => {
    const empty = compose({ requirements: decomposeWithRules(""), candidates: [] });
    expect(buildManifest(empty, meta)).toBeNull();
  });
});

describe("stackName", () => {
  it("derives a short, readable name from the objective", () => {
    expect(stackName("An agent that searches the web")).toBe("Searches the web");
    expect(stackName("   ")).toBe("Untitled stack");
    expect(stackName("x".repeat(200))).toHaveLength(61);
    expect(
      stackName(
        "An agent that researches companies, extracts product pricing and tracks competitor changes over time.",
      ),
    ).toBe("Researches companies, extracts product pricing and tracks…");
  });
});
