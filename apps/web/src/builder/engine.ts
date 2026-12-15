import type { EvidenceClaim } from "@stack-intel/contracts";
import { getCapability } from "@/catalog/taxonomy";
import type {
  AlternativeStack,
  Candidate,
  CandidateMapping,
  CoverageEntry,
  Excluded,
  IneligibleReason,
  Priority,
  RankSignal,
  Recommendation,
  Requirements,
  ScoredAlternative,
  StackPick,
} from "./types";

/**
 * Deterministic stack composition.
 *
 * 1. Eligibility: hard filters with a stated reason (inactive, local-only).
 * 2. Composition: greedy set cover over the requested capabilities. Each round
 *    adds the server that covers the most still-uncovered capabilities, with
 *    ties broken by named evidence signals in a fixed order (see `compare`).
 * 3. Explanation: every covered capability cites its catalog mapping as a
 *    "candidate" EvidenceClaim. No numeric scores exist anywhere.
 *
 * Cost and latency have not been measured for any candidate yet, so the
 * "cost" and "speed" priorities cannot change the ordering; the result says so.
 */
export const ENGINE_VERSION = "cover-v1";

export interface ComposeInput {
  requirements: Requirements;
  candidates: readonly Candidate[];
  /** Servers the user added; kept in the stack even if they cover nothing requested. */
  pinned?: readonly string[];
  /** Servers the user removed; never picked. */
  skipped?: readonly string[];
  /** Explicit tool choices for servers whose tools were observed. */
  toolSelections?: Readonly<Record<string, readonly string[]>>;
}

export function ineligibility(c: Candidate, remoteOnly: boolean): IneligibleReason | null {
  if (c.status !== "active") return "inactive";
  if (remoteOnly && !c.hasRemote) return "local_only";
  return null;
}

/** Tools selected on a server: explicit choice, else those relevant to the request (else all). */
export function selectedToolsFor(c: Candidate, requested: ReadonlySet<string>, explicit?: readonly string[]): string[] {
  const names = new Set(c.tools.map((t) => t.name));
  if (explicit) return explicit.filter((n) => names.has(n));
  const relevant = c.tools.filter((t) => t.capabilities.some((cap) => requested.has(cap))).map((t) => t.name);
  return relevant.length > 0 ? relevant : c.tools.map((t) => t.name);
}

/**
 * Capabilities a server covers given its tool selection. With observed tools,
 * coverage follows the selected tools; otherwise the server-level mapping.
 */
export function coverageOf(c: Candidate, selected: readonly string[]): CandidateMapping[] {
  if (c.tools.length === 0) return c.mappings;
  const chosen = new Set(selected);
  const caps = new Set(c.tools.filter((t) => chosen.has(t.name)).flatMap((t) => t.capabilities));
  return [...caps].map(
    (cap) =>
      c.mappings.find((m) => m.capability === cap) ?? {
        capability: cap,
        method: "keyword",
        evidence: `Observed tool ${c.tools.find((t) => t.capabilities.includes(cap))?.name ?? ""}`.trim(),
      },
  );
}

/**
 * The provider name a server is published under: the GitHub org for
 * io.github.<org>, else the domain label (com.neon → neon, ai.exa → exa).
 */
export function providerToken(namespace: string): string {
  const parts = namespace.toLowerCase().split(".");
  if (parts[0] === "io" && parts[1] === "github" && parts[2]) return parts[2];
  return parts[1] ?? parts[0] ?? "";
}

/** True when the objective names the server's provider as a whole word. */
export function namedIn(objective: string, c: Candidate): boolean {
  const token = providerToken(c.namespace);
  if (token.length < 3) return false;
  return new RegExp(`\\b${token.replace(/[^a-z0-9]/g, (ch) => `\\${ch}`)}\\b`, "i").test(objective);
}

export function signalsOf(c: Candidate, covers: readonly CandidateMapping[], objective = ""): RankSignal[] {
  const s: RankSignal[] = [];
  if (objective && namedIn(objective, c)) s.push("named_in_objective");
  if (covers.some((m) => m.method === "curated")) s.push("reviewed");
  if (c.tools.length > 0) s.push("tools_observed");
  if (c.verification === "domain") s.push("domain_verified");
  if (!c.credentialsDeclared) s.push("no_declared_credentials");
  return s;
}

interface Option {
  candidate: Candidate;
  gain: CandidateMapping[];
  named: boolean;
}

/**
 * Fixed tie-break order. A provider the user named comes first. Quality (and
 * cost/speed, which have no measurements): reviewed coverage, breadth, observed
 * tools, verified publisher (a reviewed mapping counts: the reviewer checked
 * the publisher), registry completeness, then name. Simplicity puts breadth
 * and no declared credentials first. When only the name separates two
 * candidates the order is alphabetical, and the UI says so (`tiedWith`).
 */
function compare(priority: Priority, a: Option, b: Option): number {
  const reviewed = (o: Option) => o.gain.filter((m) => m.method === "curated").length;
  const keys = (o: Option): number[] => {
    const verified = o.candidate.verification === "domain" || reviewed(o) > 0 ? 1 : 0;
    const common = [o.candidate.tools.length > 0 ? 1 : 0, verified, o.candidate.completeness];
    const named = o.named ? 1 : 0;
    return priority === "simplicity"
      ? [named, o.gain.length, o.candidate.credentialsDeclared ? 0 : 1, reviewed(o), ...common]
      : [named, reviewed(o), o.gain.length, ...common];
  };
  const ka = keys(a);
  const kb = keys(b);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i]! - ka[i]!;
  return a.candidate.name < b.candidate.name ? -1 : a.candidate.name > b.candidate.name ? 1 : 0;
}

/** True when only the name orders a before b (no evidence separates them). */
function tied(priority: Priority, a: Option, b: Option): boolean {
  return compare(priority, a, { ...b, candidate: { ...b.candidate, name: a.candidate.name } }) === 0;
}

interface Cover {
  chosen: {
    candidate: Candidate;
    selected: string[];
    explicit: boolean;
    pinned: boolean;
    covers: CandidateMapping[];
    tiedWith: string[];
  }[];
  coveredBy: Map<string, string>;
}

function cover(input: ComposeInput, eligible: readonly Candidate[], skip: ReadonlySet<string>): Cover {
  const req = input.requirements;
  const requested = new Set(req.capabilities.map((c) => c.capability));
  const uncovered = new Set(requested);
  const coveredBy = new Map<string, string>();
  const chosen: Cover["chosen"] = [];
  const add = (candidate: Candidate, pinned: boolean, tiedWith: string[] = []) => {
    const explicit = input.toolSelections?.[candidate.name];
    const selected = selectedToolsFor(candidate, requested, explicit);
    const covers = coverageOf(candidate, selected).filter((m) => requested.has(m.capability));
    chosen.push({ candidate, selected, explicit: explicit !== undefined, pinned, covers, tiedWith });
    for (const m of covers) {
      if (uncovered.delete(m.capability)) coveredBy.set(m.capability, candidate.name);
    }
  };

  const byName = new Map(eligible.map((c) => [c.name, c]));
  for (const name of input.pinned ?? []) {
    const c = byName.get(name);
    if (c && !skip.has(name) && !chosen.some((x) => x.candidate.name === name)) add(c, true);
  }
  for (;;) {
    if (uncovered.size === 0) break;
    const options: Option[] = [];
    for (const c of eligible) {
      if (skip.has(c.name) || chosen.some((x) => x.candidate.name === c.name)) continue;
      const selected = selectedToolsFor(c, requested, input.toolSelections?.[c.name]);
      const gain = coverageOf(c, selected).filter((m) => uncovered.has(m.capability));
      if (gain.length > 0) options.push({ candidate: c, gain, named: namedIn(req.objective, c) });
    }
    if (options.length === 0) break;
    options.sort((a, b) => compare(req.priority, a, b));
    const best = options[0]!;
    const ties = options
      .slice(1)
      .filter((o) => tied(req.priority, best, o))
      .map((o) => o.candidate.name);
    add(best.candidate, false, ties);
  }
  return { chosen, coveredBy };
}

function claimsFor(c: Candidate, covers: readonly CandidateMapping[]): EvidenceClaim[] {
  return covers.map((m) => {
    const cap = getCapability(m.capability)?.name ?? m.capability;
    const how = m.method === "curated" ? "reviewed mapping" : "keyword match on its registry entry";
    return {
      level: "candidate",
      statement: `${c.title ?? c.name} covers ${cap.toLowerCase()} (${how}): ${m.evidence}`.slice(0, 500),
      refs: [{ kind: "capability_mapping", capabilityId: m.capability }],
    };
  });
}

export function compose(input: ComposeInput): Recommendation {
  const req = input.requirements;
  const requested = new Set(req.capabilities.map((c) => c.capability));
  const skip = new Set(input.skipped ?? []);

  const eligible: Candidate[] = [];
  const excluded: Excluded[] = [];
  const unique = [...new Map(input.candidates.map((c) => [c.name, c])).values()];
  const pinnedNames = new Set(input.pinned ?? []);
  for (const c of unique) {
    const reason = ineligibility(c, req.remoteOnly);
    if (!reason) {
      eligible.push(c);
      continue;
    }
    const cap = c.mappings.find((m) => requested.has(m.capability))?.capability ?? null;
    const pinned = pinnedNames.has(c.name);
    // A server the user added is always reported; others only when they were relevant.
    if (cap || pinned) excluded.push({ server: c, capability: cap, reason, pinned });
  }

  const primary = cover(input, eligible, skip);
  const picks: StackPick[] = primary.chosen.map((x) => ({
    server: x.candidate,
    covers: x.covers,
    role: x.covers.length > 0 ? "required" : "pinned_unused",
    pinned: x.pinned,
    selectedTools: x.selected,
    toolsExplicit: x.explicit,
    signals: signalsOf(x.candidate, x.covers, req.objective),
    tiedWith: x.tiedWith,
    claims: claimsFor(x.candidate, x.covers),
  }));

  const coverage: CoverageEntry[] = req.capabilities.map((c) => ({
    capability: c.capability,
    required: c.required,
    coveredBy: primary.coveredBy.get(c.capability) ?? null,
  }));

  const inStack = new Set(picks.map((p) => p.server.name));
  const alternatives: Record<string, ScoredAlternative[]> = {};
  for (const cap of requested) {
    const options: Option[] = [];
    for (const c of eligible) {
      if (inStack.has(c.name) || skip.has(c.name)) continue;
      const covers = coverageOf(c, selectedToolsFor(c, requested, input.toolSelections?.[c.name]));
      const m = covers.find((x) => x.capability === cap);
      if (m) options.push({ candidate: c, gain: [m], named: namedIn(req.objective, c) });
    }
    options.sort((a, b) => compare(req.priority, a, b));
    alternatives[cap] = options.slice(0, 5).map((o) => {
      const covers = coverageOf(o.candidate, selectedToolsFor(o.candidate, requested)).filter((m) =>
        requested.has(m.capability),
      );
      return {
        server: o.candidate,
        covers: covers.map((m) => m.capability),
        signals: signalsOf(o.candidate, covers, req.objective),
      };
    });
  }

  const alternativeStacks: AlternativeStack[] = [];
  const seen = new Set([[...inStack].sort().join("|")]);
  for (const pick of picks) {
    if (pick.pinned || alternativeStacks.length >= 3) continue;
    const alt = cover(input, eligible, new Set([...skip, pick.server.name]));
    const names = alt.chosen.map((x) => x.candidate.name);
    const key = [...names].sort().join("|");
    if (names.length === 0 || seen.has(key)) continue;
    seen.add(key);
    alternativeStacks.push({
      without: pick.server.name,
      servers: names,
      covered: alt.coveredBy.size,
      reviewedMappings: alt.chosen.flatMap((x) => x.covers).filter((m) => m.method === "curated").length,
      toolsObserved: alt.chosen.filter((x) => x.candidate.tools.length > 0).length,
      credentialsDeclared: alt.chosen.filter((x) => x.candidate.credentialsDeclared).length,
    });
  }

  return {
    requirements: req,
    picks,
    coverage,
    alternatives,
    excluded: [...new Map(excluded.map((e) => [e.server.name, e])).values()],
    alternativeStacks,
    priorityUnmeasured: req.priority === "cost" || req.priority === "speed",
    candidatesConsidered: unique.length,
    engine: ENGINE_VERSION,
  };
}
