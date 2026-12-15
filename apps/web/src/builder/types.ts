import type { EvidenceClaim } from "@stack-intel/contracts";

/**
 * Types for the Stack Builder recommendation engine. The engine is
 * deterministic: the same requirements and catalog rows always give the same
 * stack. It never invents scores; orderings are explained by named evidence
 * tiers (reviewed mapping, observed tools, publisher verification…).
 */

export const PRIORITIES = ["quality", "simplicity", "cost", "speed"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABELS: Record<Priority, string> = {
  quality: "Evidence quality",
  simplicity: "Simplicity",
  cost: "Cost",
  speed: "Speed",
};

/** Why a capability is in the requirements. */
export type RequirementSource =
  { kind: "objective"; phrase: string } | { kind: "user" } | { kind: "model"; note: string };

export interface CapabilityRequirement {
  capability: string;
  required: boolean;
  source: RequirementSource;
}

/** A need the agent's own model handles, so no tool is recommended for it. */
export interface AgentHandledNeed {
  label: string;
  phrase: string;
}

export interface WriteNeed {
  capability: string | null;
  phrase: string;
}

export interface Requirements {
  objective: string;
  capabilities: CapabilityRequirement[];
  /** Complements of the required capabilities the user may add. Never auto-added. */
  suggestions: string[];
  agentHandled: AgentHandledNeed[];
  /** Phrases implying write actions. Our gateway exposes read-only tools by default. */
  writeNeeds: WriteNeed[];
  priority: Priority;
  /** Only servers with a hosted (remote) endpoint can be connected through the gateway. */
  remoteOnly: boolean;
  decomposition: { method: "rules" | "llm"; version: string; note?: string };
}

export interface CandidateMapping {
  capability: string;
  method: "curated" | "keyword";
  evidence: string;
}

export interface CandidateTool {
  name: string;
  title: string | null;
  description: string;
  readOnlyHint: boolean | null;
  capabilities: string[];
}

/** A catalog server as the engine sees it. Every field comes from the catalog. */
export interface Candidate {
  name: string;
  title: string | null;
  description: string;
  version: string;
  namespace: string;
  verification: "domain" | "github";
  status: string;
  hasRemote: boolean;
  remoteTransports: string[];
  packageRegistries: string[];
  credentialsDeclared: boolean;
  completeness: number;
  sourceUrl: string;
  mappings: CandidateMapping[];
  tools: CandidateTool[];
  toolsDiscoveredAt: string | null;
}

export type IneligibleReason = "inactive" | "local_only";

export const INELIGIBLE_LABELS: Record<IneligibleReason, string> = {
  inactive: "Not an active registry entry",
  local_only:
    "The registry lists only a local package. Our gateway connects to hosted endpoints and never runs packages.",
};

/** A named reason one candidate is listed before another. Not a score. */
export type RankSignal =
  "named_in_objective" | "reviewed" | "tools_observed" | "domain_verified" | "no_declared_credentials";

export const RANK_SIGNAL_LABELS: Record<RankSignal, string> = {
  named_in_objective: "Named in your objective",
  reviewed: "Reviewed mapping",
  tools_observed: "Tools observed",
  domain_verified: "Domain-verified publisher",
  no_declared_credentials: "No credentials declared",
};

export interface CoverageEntry {
  capability: string;
  required: boolean;
  /** Server covering it in the stack, or null when uncovered. */
  coveredBy: string | null;
}

export interface StackPick {
  server: Candidate;
  /** Requested capabilities this server covers in the stack. */
  covers: CandidateMapping[];
  /** "required": covers at least one requested capability. "pinned_unused": added by the user, covers none. */
  role: "required" | "pinned_unused";
  pinned: boolean;
  /** Selected tool names (only when tools were observed). */
  selectedTools: string[];
  toolsExplicit: boolean;
  signals: RankSignal[];
  /** Other candidates no evidence separates from this one (picked alphabetically). */
  tiedWith: string[];
  claims: EvidenceClaim[];
}

export interface ScoredAlternative {
  server: Candidate;
  covers: string[];
  signals: RankSignal[];
}

export interface Excluded {
  server: Candidate;
  /** The requested capability it would have covered; null for a server the user added that covers none. */
  capability: string | null;
  reason: IneligibleReason;
  /** The user added this server themselves, so its exclusion must be shown, never silent. */
  pinned: boolean;
}

export interface AlternativeStack {
  /** The server left out to produce this alternative. */
  without: string;
  servers: string[];
  covered: number;
  reviewedMappings: number;
  toolsObserved: number;
  credentialsDeclared: number;
}

export interface Recommendation {
  requirements: Requirements;
  picks: StackPick[];
  coverage: CoverageEntry[];
  /** Per capability: other eligible servers that cover it, best first. */
  alternatives: Record<string, ScoredAlternative[]>;
  excluded: Excluded[];
  alternativeStacks: AlternativeStack[];
  /** True when the priority could not change the ordering (no measurements exist). */
  priorityUnmeasured: boolean;
  /** Distinct catalog servers the engine evaluated (eligible or not) for this recommendation. */
  candidatesConsidered: number;
  engine: string;
}
