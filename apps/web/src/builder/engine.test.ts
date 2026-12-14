import { describe, expect, it } from "vitest";
import { EvidenceClaim } from "@stack-intel/contracts";
import { decomposeWithRules } from "./decompose";
import { compose } from "./engine";
import type { Candidate, CandidateMapping, Requirements } from "./types";

// Synthetic candidates for engine logic only (example.* names are not real servers).
function server(name: string, mappings: [string, "curated" | "keyword"][], extra: Partial<Candidate> = {}): Candidate {
  return {
    name,
    title: name.split("/")[1] ?? name,
    description: "Synthetic test server",
    version: "1.0.0",
    namespace: name.split("/")[0]!,
    verification: "domain",
    status: "active",
    hasRemote: true,
    remoteTransports: ["streamable_http"],
    packageRegistries: [],
    credentialsDeclared: false,
    completeness: 3,
    sourceUrl: "https://registry.example/servers",
    mappings: mappings.map(([capability, method]): CandidateMapping => ({ capability, method, evidence: "test" })),
    tools: [],
    toolsDiscoveredAt: null,
    ...extra,
  };
}

const req = (caps: string[], over: Partial<Requirements> = {}): Requirements => ({
  ...decomposeWithRules("", { add: caps }),
  ...over,
});

const both = server("example.both/both", [
  ["web-search", "curated"],
  ["web-extraction", "curated"],
]);
const searchOnly = server("example.search/search", [["web-search", "curated"]]);
const store = server("example.store/db", [["database", "curated"]]);
const names = (r: ReturnType<typeof compose>) => r.picks.map((p) => p.server.name);

describe("compose", () => {
  it("covers every requested capability with the fewest servers", () => {
    const r = compose({
      requirements: req(["web-search", "web-extraction", "database"]),
      candidates: [searchOnly, both, store],
    });
    expect(names(r)).toEqual(["example.both/both", "example.store/db"]);
    expect(r.coverage.every((c) => c.coveredBy !== null)).toBe(true);
  });

  it("is deterministic regardless of candidate order", () => {
    const a = compose({ requirements: req(["web-search", "database"]), candidates: [store, searchOnly, both] });
    const b = compose({ requirements: req(["web-search", "database"]), candidates: [both, store, searchOnly] });
    expect(names(a)).toEqual(names(b));
  });

  it("never picks an ineligible server and says why it was excluded", () => {
    const local = server(
      "example.local/local",
      [
        ["web-search", "curated"],
        ["web-extraction", "curated"],
      ],
      { hasRemote: false },
    );
    const r = compose({ requirements: req(["web-search"]), candidates: [local, searchOnly] });
    expect(names(r)).toEqual(["example.search/search"]);
    expect(r.excluded).toEqual([
      expect.objectContaining({ reason: "local_only", capability: "web-search", pinned: false }),
    ]);
    const inactive = server("example.old/old", [["web-search", "curated"]], { status: "deprecated" });
    expect(compose({ requirements: req(["web-search"]), candidates: [inactive] }).excluded[0]?.reason).toBe("inactive");
  });

  it("allows local-only servers when the user turns remote-only off", () => {
    const local = server("example.local/local", [["web-search", "curated"]], { hasRemote: false });
    const r = compose({ requirements: req(["web-search"], { remoteOnly: false }), candidates: [local] });
    expect(names(r)).toEqual(["example.local/local"]);
  });

  it("prefers reviewed mappings for quality and breadth for simplicity", () => {
    const broadKeyword = server("example.broad/broad", [
      ["web-search", "keyword"],
      ["database", "keyword"],
    ]);
    const q = compose({ requirements: req(["web-search", "database"]), candidates: [broadKeyword, searchOnly, store] });
    expect(names(q).sort()).toEqual(["example.search/search", "example.store/db"]);
    const s = compose({
      requirements: req(["web-search", "database"], { priority: "simplicity" }),
      candidates: [broadKeyword, searchOnly, store],
    });
    expect(names(s)).toEqual(["example.broad/broad"]);
  });

  it("says cost and speed cannot change the ranking yet, and keeps the quality order", () => {
    const quality = compose({ requirements: req(["web-search", "database"]), candidates: [store, searchOnly, both] });
    const cost = compose({
      requirements: req(["web-search", "database"], { priority: "cost" }),
      candidates: [store, searchOnly, both],
    });
    expect(cost.priorityUnmeasured).toBe(true);
    expect(quality.priorityUnmeasured).toBe(false);
    expect(names(cost)).toEqual(names(quality));
  });

  it("prefers a provider named in the objective, and flags alphabetical ties", () => {
    const a = server("example.alpha/a", [["code-hosting", "curated"]]);
    const z = server("example.zeta/z", [["code-hosting", "curated"]]);
    const tie = compose({ requirements: req(["code-hosting"]), candidates: [z, a] });
    expect(names(tie)).toEqual(["example.alpha/a"]);
    expect(tie.picks[0]?.tiedWith).toEqual(["example.zeta/z"]);
    const named = compose({
      requirements: { ...req(["code-hosting"]), objective: "Review zeta pull requests" },
      candidates: [a, z],
    });
    expect(names(named)).toEqual(["example.zeta/z"]);
    expect(named.picks[0]?.signals).toContain("named_in_objective");
    expect(named.picks[0]?.tiedWith).toEqual([]);
  });

  it("reports capabilities nothing covers instead of hiding them", () => {
    const r = compose({ requirements: req(["web-search", "payments"]), candidates: [searchOnly] });
    expect(r.coverage.find((c) => c.capability === "payments")?.coveredBy).toBeNull();
  });

  it("keeps a pinned server even when it covers nothing requested", () => {
    const r = compose({
      requirements: req(["web-search"]),
      candidates: [searchOnly, store],
      pinned: ["example.store/db"],
    });
    expect(r.picks.find((p) => p.server.name === "example.store/db")).toMatchObject({
      role: "pinned_unused",
      pinned: true,
    });
  });

  it("reports a server the user added when it is ineligible, instead of dropping it silently", () => {
    const local = server("example.local/files", [["file-storage", "keyword"]], { hasRemote: false });
    const r = compose({
      requirements: req(["web-search"]),
      candidates: [searchOnly, local],
      pinned: ["example.local/files"],
    });
    expect(names(r)).toEqual(["example.search/search"]);
    expect(r.excluded).toEqual([expect.objectContaining({ reason: "local_only", capability: null, pinned: true })]);
  });

  it("replaces a removed server with the next candidate", () => {
    const r = compose({
      requirements: req(["web-search"]),
      candidates: [both, searchOnly],
      skipped: ["example.both/both"],
    });
    expect(names(r)).toEqual(["example.search/search"]);
  });

  it("recomputes coverage from the selected tools of servers with observed tools", () => {
    const withTools = server(
      "example.tools/tools",
      [
        ["web-search", "curated"],
        ["web-extraction", "curated"],
      ],
      {
        tools: [
          { name: "search", title: null, description: "", readOnlyHint: true, capabilities: ["web-search"] },
          { name: "fetch", title: null, description: "", readOnlyHint: true, capabilities: ["web-extraction"] },
        ],
      },
    );
    const all = compose({ requirements: req(["web-search", "web-extraction"]), candidates: [withTools] });
    expect(all.picks[0]?.selectedTools).toEqual(["search", "fetch"]);
    const only = compose({
      requirements: req(["web-search", "web-extraction"]),
      candidates: [withTools],
      toolSelections: { "example.tools/tools": ["search"] },
    });
    expect(only.coverage.find((c) => c.capability === "web-extraction")?.coveredBy).toBeNull();
    expect(only.picks[0]).toMatchObject({ selectedTools: ["search"], toolsExplicit: true });
  });

  it("lists alternatives and distinct alternative stacks", () => {
    const r = compose({ requirements: req(["web-search", "web-extraction"]), candidates: [both, searchOnly] });
    expect(r.alternatives["web-search"]?.map((a) => a.server.name)).toEqual(["example.search/search"]);
    // Without "both", only search can be covered: the alternative reports partial coverage honestly.
    expect(r.alternativeStacks).toEqual([
      expect.objectContaining({ without: "example.both/both", servers: ["example.search/search"], covered: 1 }),
    ]);
    const dup = compose({ requirements: req(["web-search"]), candidates: [searchOnly, both] });
    expect(new Set(dup.alternativeStacks.map((s) => s.servers.join("|"))).size).toBe(dup.alternativeStacks.length);
  });

  it("emits valid candidate-level evidence claims citing capability mappings", () => {
    const r = compose({ requirements: req(["web-search", "database"]), candidates: [both, store] });
    const claims = r.picks.flatMap((p) => p.claims);
    expect(claims.length).toBe(2);
    for (const claim of claims) {
      expect(EvidenceClaim.safeParse(claim).success).toBe(true);
      expect(claim.level).toBe("candidate");
    }
  });
});
