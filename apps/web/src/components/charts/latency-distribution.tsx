import { cn } from "@/lib/cn";
import { niceTicks } from "./series";

export type LatencyRow = {
  key: string;
  label: string;
  /** Milliseconds. null = unknown (never zero). */
  p25: number | null;
  p50: number | null;
  p75: number | null;
  p95: number | null;
  n?: number;
};

const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/**
 * Latency distribution as box (P25–P75) + median tick + whisker to P95.
 * Pure HTML/CSS: responsive, themeable, zero client JavaScript. Values are
 * also printed beside each row and in the frame's table view.
 */
export function LatencyDistribution({ rows }: { rows: LatencyRow[] }) {
  const max = Math.max(...rows.map((r) => r.p95 ?? r.p75 ?? r.p50 ?? 0));
  const ticks = niceTicks(max / 1000, 4).map((t) => t * 1000);
  const scaleMax = ticks[ticks.length - 1] || 1;
  const pos = (ms: number) => `${(ms / scaleMax) * 100}%`;

  return (
    <div className="text-xs">
      <ul className="flex flex-col gap-3">
        {rows.map((r) => {
          const known = r.p25 !== null && r.p50 !== null && r.p75 !== null;
          const summary = known
            ? `P25 ${sec(r.p25!)}, median ${sec(r.p50!)}, P75 ${sec(r.p75!)}${r.p95 !== null ? `, P95 ${sec(r.p95)}` : ", P95 unknown"}`
            : "Latency unknown";
          return (
            <li
              key={r.key}
              className="grid grid-cols-[minmax(0,7rem)_1fr_4.5rem] items-center gap-3 sm:grid-cols-[minmax(0,9rem)_1fr_5.5rem]"
            >
              <span className="truncate text-sm text-text">{r.label}</span>
              <div className="relative h-6" role="img" aria-label={`${r.label}: ${summary}`} title={summary}>
                {ticks.map((t) => (
                  <span
                    key={t}
                    aria-hidden
                    className="absolute inset-y-0 w-px bg-[var(--chart-grid)]"
                    style={{ left: pos(t) }}
                  />
                ))}
                {known && (
                  <>
                    {r.p95 !== null && (
                      <span
                        aria-hidden
                        className="absolute top-1/2 h-px -translate-y-1/2 bg-text-muted"
                        style={{ left: pos(r.p75!), width: `calc(${pos(r.p95)} - ${pos(r.p75!)})` }}
                      />
                    )}
                    {r.p95 !== null && (
                      <span
                        aria-hidden
                        className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-text-muted"
                        style={{ left: pos(r.p95) }}
                      />
                    )}
                    <span
                      aria-hidden
                      className="absolute top-1/2 h-4 -translate-y-1/2 rounded-[3px] bg-[var(--series-1)]/25 ring-1 ring-[var(--series-1)] ring-inset"
                      style={{ left: pos(r.p25!), width: `calc(${pos(r.p75!)} - ${pos(r.p25!)})` }}
                    />
                    <span
                      aria-hidden
                      className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-text"
                      style={{ left: pos(r.p50!) }}
                    />
                  </>
                )}
              </div>
              <span className={cn("text-right font-mono tabular", known ? "text-text" : "text-text-subtle")}>
                {known ? sec(r.p50!) : "Unknown"}
                {known && (
                  <span className="block text-2xs text-text-subtle">P95 {r.p95 !== null ? sec(r.p95) : "—"}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <div
        aria-hidden
        className="mt-2 grid grid-cols-[minmax(0,7rem)_1fr_4.5rem] gap-3 sm:grid-cols-[minmax(0,9rem)_1fr_5.5rem]"
      >
        <span />
        <div className="relative h-4 text-text-muted">
          {ticks.map((t, i) => (
            <span
              key={t}
              className={cn(
                "absolute font-mono text-2xs",
                i === 0 ? "" : i === ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2",
              )}
              style={{ left: pos(t) }}
            >
              {`${Number((t / 1000).toFixed(1))}s`}
            </span>
          ))}
        </div>
        <span className="text-right text-2xs text-text-subtle">median</span>
      </div>
    </div>
  );
}
