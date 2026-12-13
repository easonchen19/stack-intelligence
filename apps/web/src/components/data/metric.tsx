import type { DataClass, Metric, UnknownReason } from "@stack-intel/contracts";
import { formatMetric } from "@stack-intel/contracts";
import type { ReactNode } from "react";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";

export const UNKNOWN_REASON_LABEL: Record<UnknownReason, string> = {
  not_measured: "Not measured yet.",
  not_reported_by_provider: "The provider does not report this value.",
  insufficient_sample: "Too few runs to report this value reliably.",
  excluded: "Excluded from this analysis.",
  not_applicable: "Not applicable here.",
};

/**
 * Renders a Metric. A missing value is never shown as 0: it reads "Not measured"
 * when we have not run the measurement yet, otherwise "Unknown", with its reason.
 */
export function MetricValue({
  metric,
  showInterval,
  className,
}: {
  metric: Metric;
  showInterval?: boolean;
  className?: string;
}) {
  if (metric.status === "unknown") {
    return (
      <Tooltip content={metric.note ?? UNKNOWN_REASON_LABEL[metric.reason]}>
        <span
          tabIndex={0}
          className={cn(
            "relative cursor-help text-text-subtle underline decoration-dotted underline-offset-4",
            className,
          )}
        >
          {metric.reason === "not_measured" ? "Not measured" : "Unknown"}
          <span className="sr-only">: {UNKNOWN_REASON_LABEL[metric.reason]}</span>
        </span>
      </Tooltip>
    );
  }
  const interval =
    showInterval && metric.ci95
      ? `${formatMetric({ ...metric, value: metric.ci95[0] })}–${formatMetric({ ...metric, value: metric.ci95[1] })}`
      : null;
  return (
    <span className={className}>
      {formatMetric(metric)}
      {interval && <span className="ml-1.5 text-xs text-text-subtle">(95% CI {interval})</span>}
    </span>
  );
}

export function SampleSize({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("font-mono text-2xs text-text-subtle tabular", className)}>
      <abbr title="sample size" className="no-underline">
        n
      </abbr>{" "}
      = {n.toLocaleString("en-US")}
    </span>
  );
}

type StatTileProps = {
  label: string;
  metric?: Metric;
  /** For non-metric figures such as counts from the catalog. */
  value?: ReactNode;
  footnote?: ReactNode;
  dataClass?: DataClass;
  className?: string;
};

/** Stat tile: label, value, sample size and provenance. Proportional figures for the value. */
export function StatTile({ label, metric, value, footnote, dataClass, className }: StatTileProps) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-lg border border-border bg-surface p-4", className)}>
      <p className="text-sm text-text-muted">{label}</p>
      <p className="text-2xl font-semibold tracking-tight">{metric ? <MetricValue metric={metric} /> : value}</p>
      {(footnote || metric?.status === "measured" || dataClass) && (
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {metric?.status === "measured" && <SampleSize n={metric.sampleSize} />}
          {footnote && <span className="text-xs text-text-subtle">{footnote}</span>}
          {dataClass && <DataClassBadge dataClass={dataClass} />}
        </div>
      )}
    </div>
  );
}
