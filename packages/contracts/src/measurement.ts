import { z } from "zod";

export const MetricUnit = z.enum(["ratio", "ms", "usd", "tokens", "count", "score", "bytes"]);
export type MetricUnit = z.infer<typeof MetricUnit>;

export const UnknownReason = z.enum([
  "not_measured",
  "not_reported_by_provider",
  "insufficient_sample",
  "excluded",
  "not_applicable",
]);
export type UnknownReason = z.infer<typeof UnknownReason>;

export const MeasuredMetric = z.object({
  status: z.literal("measured"),
  value: z.number().finite(),
  unit: MetricUnit,
  /** Number of observations the value is computed from. */
  sampleSize: z.number().int().positive(),
  /** Optional 95% confidence interval [low, high] in the same unit. */
  ci95: z.tuple([z.number().finite(), z.number().finite()]).optional(),
});

export const UnknownMetric = z.object({
  status: z.literal("unknown"),
  reason: UnknownReason,
  note: z.string().max(300).optional(),
});

/**
 * A metric is either measured (with a unit and sample size) or explicitly
 * unknown. Missing data is NEVER represented as zero.
 */
export const Metric = z
  .discriminatedUnion("status", [MeasuredMetric, UnknownMetric])
  .superRefine((metric, ctx) => {
    if (metric.status !== "measured") return;
    if (metric.unit === "ratio" && (metric.value < 0 || metric.value > 1)) {
      ctx.addIssue({ code: "custom", message: "Ratios must be between 0 and 1", path: ["value"] });
    }
    if (["ms", "usd", "tokens", "count", "bytes"].includes(metric.unit) && metric.value < 0) {
      ctx.addIssue({ code: "custom", message: `${metric.unit} cannot be negative`, path: ["value"] });
    }
    if (metric.ci95 && !(metric.ci95[0] <= metric.value && metric.value <= metric.ci95[1])) {
      ctx.addIssue({ code: "custom", message: "Value must lie inside its confidence interval", path: ["ci95"] });
    }
  });
export type Metric = z.infer<typeof Metric>;

export function measured(
  value: number,
  unit: MetricUnit,
  sampleSize: number,
  ci95?: [number, number],
): Metric {
  return Metric.parse({ status: "measured", value, unit, sampleSize, ...(ci95 ? { ci95 } : {}) });
}

export function unknown(reason: UnknownReason, note?: string): Metric {
  return Metric.parse({ status: "unknown", reason, ...(note ? { note } : {}) });
}

/**
 * Human-readable formatting. Unknown values render as "Unknown", never "0".
 */
export function formatMetric(metric: Metric): string {
  if (metric.status === "unknown") return "Unknown";
  const { value, unit } = metric;
  switch (unit) {
    case "ratio":
      return `${(value * 100).toFixed(1)}%`;
    case "ms":
      return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${Math.round(value)}ms`;
    case "usd":
      return value < 0.01 ? `$${value.toFixed(4)}` : `$${value.toFixed(3)}`;
    case "tokens":
    case "count":
    case "bytes":
      return Math.round(value).toLocaleString("en-US");
    case "score":
      return value.toFixed(2);
  }
}
