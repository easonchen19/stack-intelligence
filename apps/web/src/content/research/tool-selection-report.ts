import { z } from "zod";
import raw from "./data/tool-selection-2026-12.json";

/**
 * "How an AI agent chooses between look-alike tools" (December 2026): measured
 * tool-selection experiments E08–E10 from the research lab
 * (research/agent-capability-lab). One model made one first tool call per
 * request; every figure comes from the responses' recorded tool calls and usage.
 * The aggregate export is written by `run.py web-export`; the public JSON in
 * public/research is the same file.
 */
const ratio = z.number().min(0).max(1);
const count = z.number().int().nonnegative();

const Rate = z.object({ value: ratio, low: ratio, high: ratio });

const Condition = z.object({
  id: z.string(),
  tasks: z.number().int().positive(),
  requests: z.number().int().positive(),
  toolsShownMean: z.number().positive(),
  /** First tool call is the task's first reference tool. */
  correct: Rate,
  /** First tool call is any tool the reference solution uses. */
  anyReference: Rate,
  /** First tool call has the same capability label as the target. */
  sameCapability: Rate,
  exactArguments: Rate,
  noToolCall: ratio,
  invalidTool: ratio,
  /** Share of requests whose tool list included the target. */
  targetShown: ratio,
  /** Share of requests that used the find-more-tools option. */
  expanded: ratio,
  promptTokensMean: z.number().positive(),
  promptTokensMax: z.number().int().positive(),
  outputTokensMean: z.number().nonnegative(),
  cachedShare: ratio,
  usdPerRequest: z.number().positive(),
  latencyMedianS: z.number().positive(),
  targetShownTasks: count,
  correctWhenShown: count,
});

const Test = z.object({
  id: z.string(),
  experiment: z.enum(["e08", "e10"]),
  a: z.string(),
  b: z.string(),
  tasks: z.number().int().positive(),
  meanA: ratio,
  meanB: ratio,
  diff: z.number().min(-1).max(1),
  low: z.number().min(-1).max(1),
  high: z.number().min(-1).max(1),
  aOnly: count,
  bOnly: count,
  pExact: ratio,
  pHolm: ratio,
});

const Effect = z.object({
  factor: z.string(),
  label: z.string(),
  baseline: z.string(),
  changed: z.string(),
  meanBaseline: ratio,
  meanChanged: ratio,
  diff: z.number().min(-1).max(1),
  low: z.number().min(-1).max(1),
  high: z.number().min(-1).max(1),
  p: ratio,
});

const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

export const ToolSelectionData = z
  .object({
    id: z.string(),
    generatedAt: z.string(),
    codeCommit: z.string().regex(/^[0-9a-f]{40}$/),
    repository: z.url(),
    status: z.literal("measured"),
    run: z.object({
      model: z.string(),
      modelLabel: z.string(),
      effort: z.string(),
      maxOutputTokens: z.number().int().positive(),
      requests: z.number().int().positive(),
      successful: count,
      errors: count,
      retries: count,
      stopReasons: z.record(z.string(), count),
      spentUsd: z.number().positive(),
      spentUsdStandardRateOnly: z.number().positive(),
      approvedBudgetUsd: z.number().positive(),
      pricesAsOf: z.iso.date(),
      inputUsdPerMTok: z.number().positive(),
      outputUsdPerMTok: z.number().positive(),
      longPrompt: z
        .object({
          aboveTokens: z.number().int().positive(),
          inputUsdPerMTok: z.number().positive(),
          outputUsdPerMTok: z.number().positive(),
        })
        .nullable(),
      cacheReadMultiplier: z.number().positive(),
      cacheWriteMultiplier: z.number().positive(),
      promptTokens: count,
      outputTokens: count,
      tokenizerRatio: z.number().positive(),
      startedAt: z.iso.datetime(),
      completedAt: z.iso.datetime(),
      runner: z.string(),
      workflowRun: z.url(),
      runCommit: z.string().regex(/^[0-9a-f]{40}$/),
      resultsCommit: z.string().regex(/^[0-9a-f]{40}$/),
    }),
    design: z.object({
      tasks: z.number().int().positive(),
      seed: z.number().int(),
      prompt: z.string(),
      correctRule: z.string(),
    }),
    e08: z.object({
      conditions: z
        .array(Condition.extend({ tools: z.number().int().positive(), distractors: z.enum(["similar", "unrelated"]) }))
        .length(8),
    }),
    e09: z.object({
      conditions: z
        .array(
          Condition.extend({
            levels: z.object({
              name: z.string(),
              description: z.string(),
              paramDescriptions: z.string(),
              example: z.string(),
            }),
          }),
        )
        .length(8),
      effects: z.array(Effect).length(4),
    }),
    e10: z.object({ conditions: z.array(Condition.extend({ label: z.string() })).min(2) }),
    tests: z.array(Test).min(1),
  })
  .superRefine((d, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const r = d.run;
    if (r.successful + r.errors !== r.requests) issue("successful and failed requests don't add up");
    const stops = Object.values(r.stopReasons).reduce((a, b) => a + b, 0);
    if (stops !== r.requests) issue("stop reasons don't cover every request");
    if (r.spentUsd < r.spentUsdStandardRateOnly) issue("spend below the standard-rate spend");
    if (r.spentUsd > r.approvedBudgetUsd) issue("spend above the approved budget");
    if (Date.parse(r.completedAt) <= Date.parse(r.startedAt)) issue("run ends before it starts");
    const groups = [d.e08.conditions, d.e09.conditions, d.e10.conditions];
    const all = groups.flat();
    if (all.reduce((a, c) => a + c.requests, 0) !== r.requests) issue("conditions don't cover every request");
    for (const c of all) {
      if (c.tasks !== d.design.tasks || c.requests !== c.tasks) issue(`${c.id}: different task set`);
      for (const m of [c.correct, c.anyReference, c.sameCapability, c.exactArguments])
        if (!(m.low <= m.value && m.value <= m.high)) issue(`${c.id}: a rate is outside its interval`);
      if (c.exactArguments.value > c.correct.value + 1e-9) issue(`${c.id}: exact arguments above correct`);
      if (c.correct.value > c.anyReference.value + 1e-9) issue(`${c.id}: correct above any reference tool`);
      if (!(c.correctWhenShown <= c.targetShownTasks && c.targetShownTasks <= c.tasks))
        issue(`${c.id}: target counts out of order`);
      if (!near(c.targetShownTasks / c.tasks, c.targetShown)) issue(`${c.id}: target-shown share doesn't reconcile`);
      // A correct pick needs the target in the list, so every correct request is a correct-when-shown request.
      if (!near(c.correctWhenShown / c.tasks, c.correct.value)) issue(`${c.id}: correct count doesn't reconcile`);
    }
    for (const c of [...d.e08.conditions, ...d.e09.conditions])
      if (c.targetShown !== 1) issue(`${c.id}: the target must always be shown`);
    const byId = new Map(all.map((c) => [c.id, c]));
    for (const t of d.tests) {
      const a = byId.get(t.a);
      const b = byId.get(t.b);
      if (!a || !b) {
        issue(`${t.id}: compares a condition that doesn't exist`);
        continue;
      }
      if (!near(a.correct.value, t.meanA) || !near(b.correct.value, t.meanB)) issue(`${t.id}: means don't match`);
      if (!near(t.diff, t.meanA - t.meanB)) issue(`${t.id}: difference doesn't reconcile`);
      if (!(t.low <= t.diff && t.diff <= t.high)) issue(`${t.id}: difference outside its interval`);
      if (t.pHolm + 1e-12 < t.pExact) issue(`${t.id}: adjusted p below the raw p`);
      if (!near((t.aOnly - t.bOnly) / t.tasks, t.diff)) issue(`${t.id}: discordant pairs don't reconcile`);
    }
    for (const e of d.e09.effects) {
      if (!near(e.diff, e.meanChanged - e.meanBaseline)) issue(`${e.factor}: effect doesn't reconcile`);
      if (!(e.low <= e.diff && e.diff <= e.high)) issue(`${e.factor}: effect outside its interval`);
    }
  });
export type ToolSelectionData = z.infer<typeof ToolSelectionData>;
export type SelectionCondition = z.infer<typeof Condition>;
export type SelectionTest = z.infer<typeof Test>;

export const toolSelection: ToolSelectionData = ToolSelectionData.parse(raw);

export const e08 = (tools: number, distractors: "similar" | "unrelated") => {
  const c = toolSelection.e08.conditions.find((x) => x.tools === tools && x.distractors === distractors);
  if (!c) throw new Error(`no E08 condition N${tools}_${distractors}`);
  return c;
};

export const e10 = (id: string) => {
  const c = toolSelection.e10.conditions.find((x) => x.id === id);
  if (!c) throw new Error(`no E10 condition ${id}`);
  return c;
};

export const selectionTest = (id: string) => {
  const t = toolSelection.tests.find((x) => x.id === id);
  if (!t) throw new Error(`no paired test ${id}`);
  return t;
};

/** A share as a whole percentage ("96%"); these rates are counts out of 50 tasks. */
export const pct0 = (v: number) => `${Math.round(v * 100)}%`;

/** A difference in percentage points, with its sign ("−36 points", "+1 point"). */
export const points = (v: number) => {
  const p = Math.round(v * 100);
  return `${p < 0 ? "−" : p > 0 ? "+" : ""}${Math.abs(p)} ${Math.abs(p) === 1 ? "point" : "points"}`;
};

/** A 95% interval of a difference, in points ("−50 to −22"). */
export const pointsRange = (lo: number, hi: number) => {
  const f = (v: number) => {
    const p = Math.round(v * 1000) / 10;
    return `${p < 0 ? "−" : p > 0 ? "+" : ""}${Math.abs(p)}`;
  };
  return `${f(lo)} to ${f(hi)}`;
};

/** A p-value for reading: two significant figures, "< 0.001" below that. */
export const pValue = (p: number) => (p < 0.001 ? "< 0.001" : p.toPrecision(2));

/** Dollars per request, to four decimal places ("$0.0069"). */
export const usd4 = (v: number) => `$${v.toFixed(4)}`;
