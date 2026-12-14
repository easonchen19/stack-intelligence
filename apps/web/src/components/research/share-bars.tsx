import type { DataClass } from "@stack-intel/contracts";
import { ChartFrame } from "@/components/charts/chart-frame";
import { formatInt } from "@/lib/format";
import { pct, share } from "@/content/research/registry-report-schema";

export type ShareRow = { key: string; label: string; count: number };

/**
 * Horizontal bars for shares of one whole (a single series, so one colour and
 * no legend). Server-rendered HTML/CSS: no chart library, no client JavaScript.
 * Every bar shares the same 0–100% scale; the count and share are printed for
 * each row, and the frame's table view carries the same numbers.
 */
export function ShareBars({
  title,
  subtitle,
  rows,
  whole,
  wholeLabel,
  dataClass = "registry_metadata",
  footnote,
}: {
  title: string;
  subtitle: string;
  rows: ShareRow[];
  whole: number;
  wholeLabel: string;
  dataClass?: DataClass;
  footnote?: string;
}) {
  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      dataClass={dataClass}
      footnote={footnote}
      table={{
        columns: [{ label: "Category" }, { label: wholeLabel, numeric: true }, { label: "Share", numeric: true }],
        rows: rows.map((r) => [r.label, formatInt(r.count), pct(share(r.count, whole))]),
      }}
    >
      <ul className="flex flex-col gap-2.5 pb-3" aria-hidden>
        {rows.map((r) => {
          const ratio = share(r.count, whole);
          return (
            <li
              key={r.key}
              className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 sm:grid-cols-[minmax(0,12rem)_1fr]"
            >
              <span className="truncate text-sm text-text-muted" title={r.label}>
                {r.label}
              </span>
              <span className="flex min-w-0 items-center gap-3">
                <span className="h-5 min-w-0 flex-1">
                  <span
                    className="block h-full rounded-r-[4px] bg-[var(--series-1)]"
                    style={{ width: `${Math.max(ratio * 100, 0.5)}%` }}
                  />
                </span>
                <span className="w-24 shrink-0 text-right font-mono text-xs text-text tabular sm:w-28">
                  {pct(ratio)} <span className="text-text-subtle">· {formatInt(r.count)}</span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="sr-only">
        {title}: {rows.map((r) => `${r.label} ${pct(share(r.count, whole))}`).join(", ")}.
      </p>
    </ChartFrame>
  );
}
