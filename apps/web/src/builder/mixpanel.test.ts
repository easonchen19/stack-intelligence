import { describe, expect, it } from "vitest";
import { builderMixpanelEvents, complexityBand, exportProps } from "./mixpanel";
import { parseBuilderState } from "./state";
import type { Recommendation } from "./types";

const claim = (level: string) => ({ level, statement: "s", refs: [] });
const rec = {
  requirements: { priority: "quality" },
  picks: [
    { server: { name: "com.example/search" }, claims: [claim("candidate"), claim("community_observed")] },
    { server: { name: "com.example/store" }, claims: [claim("candidate")] },
  ],
  coverage: [
    { capability: "web-search", required: true, coveredBy: "com.example/search" },
    { capability: "storage", required: true, coveredBy: "com.example/store" },
    { capability: "web-extraction", required: true, coveredBy: null },
    { capability: "email", required: false, coveredBy: null },
  ],
  candidatesConsidered: 37,
  engine: "rules-v1",
} as unknown as Recommendation;

const byName = (events: { name: string; props: object }[]) => Object.fromEntries(events.map((e) => [e.name, e.props]));

describe("builder Mixpanel events", () => {
  it("send nothing without an objective", () => {
    expect(builderMixpanelEvents(parseBuilderState({}), rec)).toEqual([]);
  });

  it("an objective as given starts, defines, matches and composes, without the objective text or names", () => {
    const events = builderMixpanelEvents(parseBuilderState({ intent: "track competitor pricing for acme" }), rec);
    expect(events.map((e) => e.name)).toEqual([
      "agent_job_started",
      "agent_job_defined",
      "capability_matching_ran",
      "stack_composed",
    ]);
    const p = byName(events);
    // A custom objective has no blueprint, so use_case_area is omitted rather than invented.
    expect(p.agent_job_started).toEqual({ job_template: "custom" });
    expect(p.agent_job_defined).toEqual({ capability_count_required: 3, job_complexity_band: "medium" });
    expect(p.capability_matching_ran).toEqual({
      evidence_strategy: "quality",
      required_capabilities_matched_ratio: 0.667,
      candidate_count_considered: 37,
    });
    expect(p.stack_composed).toEqual({
      tools_selected_count: 2,
      evidence_level_breakdown: ["candidate", "community_observed"],
    });
    const json = JSON.stringify(events);
    for (const secret of ["acme", "competitor", "com.example"]) expect(json).not.toContain(secret);
  });

  it("a blueprint names its template and use-case area", () => {
    const events = builderMixpanelEvents(parseBuilderState({ example: "company-intelligence" }), rec);
    expect(byName(events).agent_job_started).toEqual({
      job_template: "company_intelligence",
      use_case_area: "market_intelligence",
    });
  });

  it("customising doesn't restart the job", () => {
    const events = builderMixpanelEvents(parseBuilderState({ intent: "x", priority: "cost" }), rec);
    expect(events.map((e) => e.name)).not.toContain("agent_job_started");
    expect(events.map((e) => e.name)).toContain("capability_matching_ran");
  });

  it("omits ratios and bands that have no source, and stack_composed when nothing was composed", () => {
    const empty = { ...rec, picks: [], coverage: [], candidatesConsidered: 0 } as unknown as Recommendation;
    const p = byName(builderMixpanelEvents(parseBuilderState({ intent: "x" }), empty));
    expect(p.agent_job_defined).toEqual({ capability_count_required: 0 });
    expect(p.capability_matching_ran).toEqual({ evidence_strategy: "quality", candidate_count_considered: 0 });
    expect(p.stack_composed).toBeUndefined();
  });

  it("bands complexity by required capabilities", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(complexityBand)).toEqual([
      undefined,
      "low",
      "low",
      "medium",
      "medium",
      "high",
      "high",
    ]);
  });
});

describe("manifest export event", () => {
  it("reports the share of benchmark-tested evidence, and that no benchmark run was requested", () => {
    expect(exportProps([{ level: "candidate" }, { level: "candidate" }])).toEqual({
      benchmark_job_requested: false,
      evidence_coverage_score: 0,
    });
    expect(
      exportProps([{ level: "candidate" }, { level: "benchmark_tested" }, { level: "production_validated" }]),
    ).toEqual({ benchmark_job_requested: false, evidence_coverage_score: 0.667 });
    expect(exportProps([])).toEqual({ benchmark_job_requested: false });
  });
});
