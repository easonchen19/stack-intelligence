import { z } from "zod";
import raw from "./data/agent-capability-intelligence-2026-12.json";

/**
 * "Agent capability intelligence" (December 2026): supply, demand and tool
 * discovery measured offline over public MCP datasets. The aggregate export is
 * written by the research lab (research/agent-capability-lab, `run.py
 * web-export`); the public JSON in public/research is the same file. No tool or
 * model was invoked for any figure here.
 */
const ratio = z.number().min(0).max(1);
const count = z.number().int().nonnegative();

const Source = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["collected", "not_collected"]),
  revision: z.string().nullable(),
  license: z.string(),
  redistribution: z.enum(["allowed_with_attribution", "identifiers_only", "not_allowed"]),
  toolRecords: count.nullable(),
  taskRecords: count.nullable(),
});

const RetrievalRow = z.object({
  method: z.string(),
  label: z.string(),
  k: z.number().int().positive(),
  tasks: z.number().int().positive(),
  recall: ratio,
  recallLow: ratio,
  recallHigh: ratio,
  hit: ratio,
  completeCoverage: ratio,
  /** Mean serialized definition tokens of the K tools shown, across tasks. */
  meanTokens: z.number().nonnegative(),
  /** Share of shown tools with no relevance judgement (not known to be wrong). */
  unjudgedShare: ratio,
});

const Hypothesis = z.object({
  id: z.string(),
  a: z.string(),
  b: z.string(),
  aLabel: z.string(),
  bLabel: z.string(),
  metric: z.string(),
  tasks: z.number().int().positive(),
  meanA: ratio,
  meanB: ratio,
  diff: z.number(),
  ciLow: z.number(),
  ciHigh: z.number(),
  pHolm: ratio,
  supported: z.boolean(),
});

const Finding = z.object({
  id: z.string(),
  statement: z.string(),
  value: z.string(),
  numerator: z.string(),
  denominator: z.string(),
  validation: z.string(),
  note: z.string(),
});

const near = (a: number, b: number, tol = 0.00051) => Math.abs(a - b) <= tol;

export const CapabilityIntelligenceData = z
  .object({
    id: z.string(),
    generatedAt: z.string(),
    codeCommit: z.string().regex(/^[0-9a-f]{40}$/),
    repository: z.url(),
    sources: z.array(Source).min(1),
    supply: z.object({
      observedToolRecords: count,
      toolIdentities: count,
      uniqueDefinitions: count,
      serverProjectsWithTools: count,
      providersWithObservedTools: count,
      unclassifiedShare: ratio,
      identitiesSharingDefinition: count,
      identitiesFingerprinted: count,
      medianDefinitionTokens: z.number().positive(),
      serversChanged: count,
      serversObservedTwice: count,
      changedShare: ratio,
      changesWithoutVersionChange: ratio,
      streams: z.array(
        z.object({ stream: z.string(), toolRecords: count, toolIdentities: count, serverProjects: count }),
      ),
    }),
    demand: z.object({
      tasks: z.number().int().positive(),
      medianEnabledTools: z.number(),
      medianEnabledServers: z.number(),
      medianUniqueReferenceTools: z.number(),
      medianReferenceCalls: z.number(),
      crossServerTasks: count,
      crossServerLow: ratio,
      crossServerHigh: ratio,
      valueFlowTasks: count,
      medianUtilization: ratio,
      meanUtilization: ratio,
      utilizationLow: ratio,
      utilizationHigh: ratio,
      enabledToolUniverse: count,
      toolsNeverCalled: count,
      totalCalls: count,
      top10pctShareOfCalls: ratio,
      giniCalls: ratio,
      distinctCapabilityStacks: count,
      intentions: z.array(z.object({ parent: z.string(), tasks: count })),
    }),
    alignment: z.object({
      referencedTools: count,
      verified: count,
      candidate: count,
      serverOnly: count,
      unmatched: count,
      leavesDemanded: count,
      leavesWithoutSupply: count,
      medianProvidersPerLeaf: z.number().nonnegative(),
    }),
    retrieval: z.object({
      evalTasks: z.number().int().positive(),
      inventoryTools: z.number().int().positive(),
      k10: z.array(RetrievalRow).min(1),
      k20: z.array(RetrievalRow).min(1),
      hypotheses: z.array(Hypothesis),
      catalog: z.object({
        definitions: z.number().int().positive(),
        tasksWithMappedReference: count,
        k10: z.array(RetrievalRow).min(1),
      }),
    }),
    inference: z.object({ status: z.string() }).loose(),
    findings: z.array(Finding).min(1),
  })
  .superRefine((d, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const s = d.supply;
    if (!(s.uniqueDefinitions <= s.toolIdentities && s.toolIdentities <= s.observedToolRecords))
      issue("supply must narrow: records ≥ identities ≥ unique definitions");
    if (s.streams.reduce((n, r) => n + r.toolRecords, 0) !== s.observedToolRecords)
      issue("stream tool records don't sum to the observed total");
    if (s.streams.some((r) => r.toolIdentities > r.toolRecords)) issue("a stream has more identities than records");
    if (s.identitiesSharingDefinition > s.identitiesFingerprinted || s.identitiesFingerprinted > s.toolIdentities)
      issue("shared-definition counts exceed their base");
    if (s.serversChanged > s.serversObservedTwice || !near(s.changedShare, s.serversChanged / s.serversObservedTwice))
      issue("changed-server share doesn't reconcile");

    const m = d.demand;
    if (m.crossServerTasks > m.tasks || m.valueFlowTasks > m.tasks) issue("more demand tasks counted than exist");
    const xs = m.crossServerTasks / m.tasks;
    if (!(m.crossServerLow <= xs && xs <= m.crossServerHigh)) issue("cross-server share outside its interval");
    if (!(m.utilizationLow <= m.meanUtilization && m.meanUtilization <= m.utilizationHigh))
      issue("mean utilization outside its interval");
    if (m.toolsNeverCalled > m.enabledToolUniverse) issue("more never-called tools than enabled tools");
    if (m.intentions.some((r) => r.tasks > m.tasks)) issue("an intention covers more tasks than exist");

    const a = d.alignment;
    if (a.verified + a.candidate + a.serverOnly + a.unmatched !== a.referencedTools)
      issue("alignment classes don't sum to the referenced tools");
    if (a.leavesWithoutSupply > a.leavesDemanded) issue("more unsupplied leaves than demanded leaves");

    const r = d.retrieval;
    for (const row of [...r.k10, ...r.k20, ...r.catalog.k10]) {
      if (!(row.recallLow <= row.recall && row.recall <= row.recallHigh))
        issue(`${row.method}@${row.k}: recall outside its interval`);
      if (row.recall > row.hit + 1e-9) issue(`${row.method}@${row.k}: recall above hit rate`);
    }
    if (r.k10.some((x) => x.k !== 10 || x.tasks !== r.evalTasks) || r.k20.some((x) => x.k !== 20))
      issue("retrieval tables mix shortlist sizes or task sets");
    if (r.catalog.k10.some((x) => x.tasks !== r.catalog.tasksWithMappedReference))
      issue("catalog rows don't use the mapped-reference task set");
    const byMethod = new Map(r.k10.map((x) => [x.method, x.recall]));
    for (const h of r.hypotheses) {
      if (!near(h.diff, h.meanA - h.meanB, 0.0002)) issue(`${h.id}: difference ≠ meanA − meanB`);
      if (!(h.ciLow <= h.diff && h.diff <= h.ciHigh)) issue(`${h.id}: difference outside its interval`);
      if (h.supported !== (h.diff > 0 && h.pHolm < 0.05)) issue(`${h.id}: verdict disagrees with the effect and p`);
      if (
        h.metric === "recall@10" &&
        (!near(byMethod.get(h.a) ?? -1, h.meanA) || !near(byMethod.get(h.b) ?? -1, h.meanB))
      )
        issue(`${h.id}: means disagree with the recall@10 table`);
    }
  });
export type CapabilityIntelligenceData = z.infer<typeof CapabilityIntelligenceData>;
export type RetrievalRow = z.infer<typeof RetrievalRow>;

export const capabilityIntelligence: CapabilityIntelligenceData = CapabilityIntelligenceData.parse(raw);

/** A ratio as a percentage with one decimal place. */
export const pct1 = (v: number) => `${(Math.round(v * 1000) / 10).toFixed(1)}%`;

/** A signed difference in percentage points, one decimal place ("0.0 pp" when it rounds to zero). */
export const pp = (v: number) => {
  const tenths = Math.round(Math.abs(v) * 1000);
  return `${tenths === 0 ? "" : v > 0 ? "+" : "−"}${(tenths / 10).toFixed(1)} pp`;
};

export const retrievalRow = (rows: readonly RetrievalRow[], method: string) => {
  const row = rows.find((x) => x.method === method);
  if (!row) throw new Error(`no retrieval row for ${method}`);
  return row;
};

export const finding = (id: string) => {
  const f = capabilityIntelligence.findings.find((x) => x.id === id);
  if (!f) throw new Error(`no finding ${id}`);
  return f;
};

/** Human labels for the lab's capability parents ("information_retrieval" → "Information retrieval"). */
export const parentLabel = (parent: string) => parent.charAt(0).toUpperCase() + parent.slice(1).replaceAll("_", " ");
