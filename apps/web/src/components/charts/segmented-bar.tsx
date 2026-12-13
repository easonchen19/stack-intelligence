import { seriesColorMap } from "./series";

export type Segment = { key: string; label: string; value: number };

type Props = {
  rows: { key: string; label: string; segments: Segment[] }[];
  /** Stable entity order for color assignment, shared by every row and the legend. */
  segmentOrder: { key: string; label: string }[];
};

const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * Tall segmented bars (part-to-whole, ≤ 6 parts), e.g. which tool a model
 * selected. 28px tall, 2px surface gap, share printed only where it fits.
 * Pure HTML/CSS; legend names the parts; the frame's table view carries values.
 */
export function SegmentedBars({ rows, segmentOrder }: Props) {
  if (segmentOrder.length > 6) throw new Error("Segmented bars support at most 6 parts; fold the rest into Other");
  const colors = seriesColorMap(segmentOrder.map((s) => s.key));
  // Each slot has a theme token for label ink that meets WCAG 4.5:1 on its fill.
  const ink = (key: string) => `var(--on-series-${segmentOrder.findIndex((s) => s.key === key) + 1})`;
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-muted">
        {segmentOrder.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: colors.get(s.key) }} />
            {s.label}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-3">
        {rows.map((row) => {
          const total = row.segments.reduce((a, s) => a + s.value, 0) || 1;
          const ordered = segmentOrder
            .map((o) => row.segments.find((s) => s.key === o.key))
            .filter((s): s is Segment => Boolean(s && s.value > 0));
          const summary = ordered.map((s) => `${s.label} ${pct(s.value / total)}`).join(", ");
          return (
            <li
              key={row.key}
              className="flex flex-col gap-1.5 sm:grid sm:grid-cols-[9rem_1fr] sm:items-center sm:gap-3"
            >
              <span className="truncate text-sm text-text">{row.label}</span>
              <div className="flex h-7 gap-0.5" role="img" aria-label={`${row.label}: ${summary}`}>
                {ordered.map((s) => {
                  const share = s.value / total;
                  return (
                    <span
                      key={s.key}
                      title={`${s.label}: ${pct(share)}`}
                      className="flex items-center overflow-hidden rounded-[4px] pl-1.5 font-mono text-2xs font-medium"
                      style={{ width: `${share * 100}%`, background: colors.get(s.key), color: ink(s.key) }}
                    >
                      {share >= 0.12 && <span aria-hidden>{pct(share)}</span>}
                    </span>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
