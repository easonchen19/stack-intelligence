import { z } from "zod";
import raw from "./data/tool-exposure-cost-2026-12.json";

/**
 * "What it costs to show an agent its tools" (December 2026): a modelled cost of
 * exposing MCP tool definitions to a model, and where capabilities overlap. The
 * aggregate export is written by the research lab (research/agent-capability-lab,
 * `run.py experiments --only e12` then `run.py web-export`); the public JSON in
 * public/research is the same file. No model was called for any figure here:
 * dollar amounts are token counts multiplied by list prices.
 */
const ratio = z.number().min(0).max(1);
const count = z.number().int().nonnegative();
const tokens = z.number().nonnegative();

const Model = z.object({ id: z.string(), label: z.string(), inputUsdPerMTok: z.number().positive() });

const Strategy = z.object({
  id: z.string(),
  label: z.string(),
  tasks: z.number().int().positive(),
  /** Median number of tool definitions shown per request. */
  toolsShown: z.number().positive(),
  perRequestMedian: tokens,
  perRequestMean: tokens,
  /** Definition tokens per request × the task's model turns. */
  perTaskMedian: tokens,
  perTaskMean: tokens,
  perTaskMeanLow: tokens,
  perTaskMeanHigh: tokens,
  perTaskP90: tokens,
  ratioToTaskEnabled: z.number().positive(),
  /** Share of the task's reference tools included in what the model sees. */
  recall: ratio,
  recallLow: ratio,
  recallHigh: ratio,
  /** Share of tasks with every reference tool included. */
  complete: ratio,
  completeLow: ratio,
  completeHigh: ratio,
  costs: z.array(z.object({ model: z.string(), usdPer1000Tasks: z.number().nonnegative() })).min(1),
});

const Capability = z.object({
  id: z.string(),
  label: z.string(),
  parentLabel: z.string(),
  tasks: count,
  referenceTools: count,
  providers: count,
  toolsChecked: count,
  withAlternative: count,
  medianAlternativeProviders: z.number().nonnegative().nullable(),
});

const Cooccurrence = z.object({
  a: z.string(),
  aLabel: z.string(),
  b: z.string(),
  bLabel: z.string(),
  tasksBoth: count,
  tasksA: count,
  tasksB: count,
  lift: z.number().nonnegative(),
});

const rel = (a: number, b: number, tol = 0.002) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

export const ToolExposureCostData = z
  .object({
    id: z.string(),
    generatedAt: z.string(),
    codeCommit: z.string().regex(/^[0-9a-f]{40}$/),
    repository: z.url(),
    status: z.literal("modelled"),
    pricesAsOf: z.iso.date(),
    models: z.array(Model).min(1),
    exposure: z.object({
      tasks: z.number().int().positive(),
      inventoryTools: z.number().int().positive(),
      inventoryTokens: tokens,
      definitionTiers: z.object({ exact: count, nearest: count, lineage: count, nameOnly: count }),
      turns: z.object({ median: z.number(), mean: z.number(), p90: z.number(), min: z.number(), max: z.number() }),
      resentShare: ratio,
      retrievalMethod: z.string(),
      strategies: z.array(Strategy).min(2),
    }),
    overlap: z.object({
      tasks: z.number().int().positive(),
      capabilitiesDemanded: count,
      medianProviders: z.number().nonnegative(),
      minProviders: count,
      identities: count,
      identityShareInSharedDefinitions: ratio,
      definitionsSharedAcrossProviders: count,
      identitiesInCrossProviderDefinitions: count,
      alternatives: z.object({ referenceTools: count, cos07: count, cos08: count, cos09: count }),
      distinctCapabilityStacks: count,
      capabilities: z.array(Capability).min(1),
      cooccurrence: z.array(Cooccurrence).min(1),
      topStacks: z.array(z.object({ parents: z.array(z.string()).min(1), tasks: count })),
    }),
  })
  .superRefine((d, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const e = d.exposure;
    const t = e.definitionTiers;
    if (t.exact + t.nearest + t.lineage + t.nameOnly !== e.inventoryTools)
      issue("definition tiers don't sum to the inventory");
    if (!(e.turns.min <= e.turns.median && e.turns.median <= e.turns.p90 && e.turns.p90 <= e.turns.max))
      issue("turn statistics are out of order");
    const all = e.strategies.find((s) => s.id === "all_220");
    const enabled = e.strategies.find((s) => s.id === "task_enabled");
    if (!all || !enabled) return issue("the all-tools and task's-own-tools strategies are required");
    if (all.toolsShown !== e.inventoryTools || !rel(all.perRequestMedian, e.inventoryTokens))
      issue("the all-tools strategy doesn't show the whole inventory");
    const price = new Map(d.models.map((m) => [m.id, m.inputUsdPerMTok]));
    for (const s of e.strategies) {
      if (s.tasks !== e.tasks) issue(`${s.id}: different task set`);
      if (!(s.perTaskMeanLow <= s.perTaskMean && s.perTaskMean <= s.perTaskMeanHigh))
        issue(`${s.id}: mean outside its interval`);
      if (!(s.recallLow <= s.recall && s.recall <= s.recallHigh)) issue(`${s.id}: recall outside its interval`);
      if (!(s.completeLow <= s.complete && s.complete <= s.completeHigh))
        issue(`${s.id}: complete coverage outside its interval`);
      if (s.complete > s.recall + 1e-9) issue(`${s.id}: complete coverage above recall`);
      if (s.perTaskMedian < s.perRequestMedian * e.turns.min - 1)
        issue(`${s.id}: per-task tokens below one request per turn`);
      if (!rel(s.ratioToTaskEnabled, s.perTaskMean / enabled.perTaskMean)) issue(`${s.id}: ratio doesn't reconcile`);
      if (s.costs.length !== d.models.length) issue(`${s.id}: a model's cost is missing`);
      for (const c of s.costs) {
        const p = price.get(c.model);
        if (p === undefined) issue(`${s.id}: cost for an unknown model`);
        else if (Math.abs(c.usdPer1000Tasks - (s.perTaskMean * p * 1000) / 1e6) > 0.006)
          issue(`${s.id}/${c.model}: cost ≠ mean tokens × price`);
      }
    }
    const o = d.overlap;
    if (o.identitiesInCrossProviderDefinitions > o.identities) issue("cross-provider identities exceed the total");
    const al = o.alternatives;
    if (!(al.cos09 <= al.cos08 && al.cos08 <= al.cos07 && al.cos07 <= al.referenceTools))
      issue("alternative counts must shrink as the threshold rises");
    for (const c of o.capabilities) {
      if (c.tasks > o.tasks) issue(`${c.id}: more tasks than exist`);
      if (c.providers < o.minProviders) issue(`${c.id}: fewer providers than the stated minimum`);
      if (c.withAlternative > c.toolsChecked) issue(`${c.id}: more tools with alternatives than tools checked`);
    }
    for (const c of o.cooccurrence) {
      if (c.tasksBoth > Math.min(c.tasksA, c.tasksB)) issue(`${c.a}+${c.b}: joint count exceeds a marginal`);
      const n = o.tasks;
      if (!rel(c.lift, c.tasksBoth / n / ((c.tasksA / n) * (c.tasksB / n)), 0.001))
        issue(`${c.a}+${c.b}: lift doesn't reconcile`);
    }
  });
export type ToolExposureCostData = z.infer<typeof ToolExposureCostData>;
export type ExposureStrategy = z.infer<typeof Strategy>;

export const toolExposureCost: ToolExposureCostData = ToolExposureCostData.parse(raw);

export const strategy = (id: string) => {
  const s = toolExposureCost.exposure.strategies.find((x) => x.id === id);
  if (!s) throw new Error(`no exposure strategy ${id}`);
  return s;
};

export const costOf = (s: ExposureStrategy, model: string) => {
  const c = s.costs.find((x) => x.model === model);
  if (!c) throw new Error(`no ${model} cost for ${s.id}`);
  return c.usdPer1000Tasks;
};

/** Dollars: whole dollars from $100, cents below. */
export const usd = (v: number) => (v >= 100 ? `$${Math.round(v).toLocaleString("en-US")}` : `$${v.toFixed(2)}`);

/** A multiple with one decimal place ("15.9×"). */
export const times = (v: number) => `${v.toFixed(1)}×`;
