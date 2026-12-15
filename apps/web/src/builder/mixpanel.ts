/**
 * Mixpanel events for the Stack Builder and saved stacks (tracking plan:
 * docs/DATA_CONTRACTS.md, "Product analytics"). Built on the server from the
 * recommendation and handed to the page as plain values: counts, enums and
 * evidence levels only, never the objective text or server and tool names.
 */
import { EVIDENCE_LEVEL_RANK, type EvidenceLevel } from "@stack-intel/contracts";
import { ratio, type MixpanelEventSpec, type MixpanelProps } from "@/lib/mixpanel-events";
import { customizationCount } from "./analytics";
import type { BuilderState } from "./state";
import type { Recommendation } from "./types";

/** A product grouping of the homepage blueprints. Custom objectives have none, so the property is omitted. */
const USE_CASE_AREAS: Readonly<Record<string, string>> = {
  "deep-research": "research",
  "academic-research": "research",
  "company-intelligence": "market_intelligence",
  "software-engineering": "software_engineering",
  "web-data-extraction": "data_extraction",
};

/** By the number of required capabilities: 1-2 low, 3-4 medium, 5+ high. None when nothing is required. */
export function complexityBand(required: number): "low" | "medium" | "high" | undefined {
  if (required <= 0) return undefined;
  return required <= 2 ? "low" : required <= 4 ? "medium" : "high";
}

export function evidenceLevels(rec: Recommendation): EvidenceLevel[] {
  const levels = new Set(rec.picks.flatMap((p) => p.claims.map((c) => c.level)));
  return [...levels].sort((a, b) => EVIDENCE_LEVEL_RANK[a] - EVIDENCE_LEVEL_RANK[b]);
}

/**
 * Events for one builder view. The engine decomposes, matches and composes in
 * one step, so a view with an objective is one pass through all three:
 * - agent_job_started: an objective as given, before any customisation.
 * - agent_job_defined, capability_matching_ran: every view with an objective.
 * - stack_composed: every view that shows a stack (at least one server).
 */
export function builderMixpanelEvents(state: BuilderState, rec: Recommendation): MixpanelEventSpec[] {
  if (!state.intent) return [];
  const events: MixpanelEventSpec[] = [];
  if (customizationCount(state) === 0) {
    const area = state.example ? USE_CASE_AREAS[state.example] : undefined;
    events.push({
      name: "agent_job_started",
      props: {
        job_template: state.example ? state.example.replaceAll("-", "_") : "custom",
        ...(area ? { use_case_area: area } : {}),
      },
    });
  }
  const required = rec.coverage.filter((c) => c.required);
  const covered = required.filter((c) => c.coveredBy !== null).length;
  const band = complexityBand(required.length);
  events.push({
    name: "agent_job_defined",
    props: { capability_count_required: required.length, ...(band ? { job_complexity_band: band } : {}) },
  });
  events.push({
    name: "capability_matching_ran",
    props: {
      evidence_strategy: rec.requirements.priority,
      ...(required.length > 0 ? { required_capabilities_matched_ratio: ratio(covered, required.length) } : {}),
      candidate_count_considered: rec.candidatesConsidered,
    },
  });
  if (rec.picks.length > 0) {
    events.push({
      name: "stack_composed",
      // A stack's members are MCP servers; tool-level selection inside a server isn't counted.
      props: { tools_selected_count: rec.picks.length, evidence_level_breakdown: evidenceLevels(rec) },
    });
  }
  return events;
}

/**
 * Manifest download from a saved stack. No benchmark run can be requested
 * from the product, so benchmark_job_requested is false. Coverage: the share
 * of the stack's evidence claims that are benchmark-tested or better (0 until
 * Optivio Lab publishes results); omitted when the stack has no claims.
 */
export function exportProps(evidence: ReadonlyArray<{ level: EvidenceLevel }>): MixpanelProps {
  const tested = evidence.filter((c) => EVIDENCE_LEVEL_RANK[c.level] >= EVIDENCE_LEVEL_RANK.benchmark_tested).length;
  return {
    benchmark_job_requested: false,
    ...(evidence.length > 0 ? { evidence_coverage_score: ratio(tested, evidence.length) } : {}),
  };
}
