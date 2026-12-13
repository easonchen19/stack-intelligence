import { z } from "zod";
import { Metric } from "./measurement";
import { IsoDateTime } from "./primitives";

/** Where an execution record originated. Required on every execution record. */
export const DataOrigin = z.enum(["internal_benchmark", "external_test", "customer_production"]);
export type DataOrigin = z.infer<typeof DataOrigin>;

/** Models are always recorded with an explicit, pinned version. */
export const ModelRef = z.object({
  provider: z.string().min(1).max(80),
  model: z.string().min(1).max(120),
  version: z.string().min(1).max(120),
});
export type ModelRef = z.infer<typeof ModelRef>;

export const ExperimentType = z.enum(["individual_tool", "selection_preference", "stack_performance"]);
export type ExperimentType = z.infer<typeof ExperimentType>;

export const RunStatus = z.enum(["completed", "failed", "timeout", "budget_exceeded", "excluded"]);
export type RunStatus = z.infer<typeof RunStatus>;

export const TaskOutcomeValue = z.enum(["success", "partial", "failure", "unknown"]);
export type TaskOutcomeValue = z.infer<typeof TaskOutcomeValue>;

export const ToolCallRecord = z.object({
  seq: z.number().int().nonnegative(),
  serverId: z.string().min(1),
  toolName: z.string().min(1).max(256),
  startedAt: IsoDateTime,
  durationMs: Metric,
  status: z.enum(["ok", "error", "timeout", "rejected"]),
  errorCategory: z.string().max(80).optional(),
  retries: z.number().int().nonnegative(),
  inputBytes: z.number().int().nonnegative().optional(),
  outputBytes: z.number().int().nonnegative().optional(),
});
export type ToolCallRecord = z.infer<typeof ToolCallRecord>;

/** One agent run of one task against one stack with one model. */
export const RunRecord = z
  .object({
    runId: z.string().min(1),
    experimentId: z.string().min(1),
    experimentType: ExperimentType,
    taskId: z.string().min(1),
    taskVersion: z.string().min(1),
    model: ModelRef,
    stackId: z.string().min(1),
    stackRevision: z.number().int().positive(),
    origin: DataOrigin,
    /** Live research runs are controlled experiments; fixture runs are synthetic. */
    dataClass: z.enum(["controlled_experiment", "synthetic_demo"]),
    /** Tool names actually presented to the model. */
    presentedTools: z.array(z.string().min(1)),
    toolCalls: z.array(ToolCallRecord),
    status: RunStatus,
    exclusionReason: z.string().min(1).max(500).optional(),
    outcome: TaskOutcomeValue,
    qualityScore: Metric,
    latencyMs: Metric,
    costUsd: Metric,
    modelTokens: Metric,
    evaluatorVersion: z.string().min(1),
    startedAt: IsoDateTime,
    finishedAt: IsoDateTime.optional(),
  })
  .superRefine((run, ctx) => {
    if (run.status === "excluded" && !run.exclusionReason) {
      ctx.addIssue({ code: "custom", path: ["exclusionReason"], message: "Excluded runs must state why" });
    }
    if (run.dataClass === "controlled_experiment" && run.origin !== "internal_benchmark") {
      ctx.addIssue({
        code: "custom",
        path: ["origin"],
        message: "Controlled experiments originate from internal_benchmark",
      });
    }
  });
export type RunRecord = z.infer<typeof RunRecord>;

/** Minimum included runs before an aggregate may be published at all. */
export const MIN_RUNS_FOR_PUBLICATION = 10;
/** Minimum included runs per arm before results may be presented as a ranking. */
export const MIN_RUNS_FOR_RANKING = 30;

/** Aggregate metrics for one stack × model within one experiment. */
export const BenchmarkAggregate = z
  .object({
    experimentId: z.string().min(1),
    benchmarkVersion: z.string().min(1),
    taskCategory: z.string().min(1),
    stackId: z.string().min(1),
    model: ModelRef,
    dataClass: z.enum(["controlled_experiment", "synthetic_demo"]),
    runsTotal: z.number().int().nonnegative(),
    runsIncluded: z.number().int().nonnegative(),
    runsExcluded: z.number().int().nonnegative(),
    completionRate: Metric,
    toolCallSuccessRate: Metric,
    qualityScore: Metric,
    latencyP50Ms: Metric,
    latencyP95Ms: Metric,
    costPerCompletedTaskUsd: Metric,
    costPerSuccessfulTaskUsd: Metric,
    retryRate: Metric,
    computedAt: IsoDateTime,
  })
  .superRefine((agg, ctx) => {
    if (agg.runsIncluded + agg.runsExcluded !== agg.runsTotal) {
      ctx.addIssue({ code: "custom", path: ["runsTotal"], message: "Included + excluded runs must equal total runs" });
    }
    const metrics = [
      "completionRate",
      "toolCallSuccessRate",
      "qualityScore",
      "latencyP50Ms",
      "latencyP95Ms",
      "costPerCompletedTaskUsd",
      "costPerSuccessfulTaskUsd",
      "retryRate",
    ] as const;
    for (const key of metrics) {
      const metric = agg[key];
      if (metric.status === "measured" && metric.sampleSize > agg.runsIncluded) {
        ctx.addIssue({ code: "custom", path: [key], message: "Sample size cannot exceed included runs" });
      }
    }
  });
export type BenchmarkAggregate = z.infer<typeof BenchmarkAggregate>;

export type PublicationStatus = "publishable" | "publishable_without_ranking" | "not_publishable";

export function publicationStatus(agg: Pick<BenchmarkAggregate, "dataClass" | "runsIncluded">): PublicationStatus {
  if (agg.dataClass !== "controlled_experiment") return "not_publishable";
  if (agg.runsIncluded < MIN_RUNS_FOR_PUBLICATION) return "not_publishable";
  if (agg.runsIncluded < MIN_RUNS_FOR_RANKING) return "publishable_without_ranking";
  return "publishable";
}
