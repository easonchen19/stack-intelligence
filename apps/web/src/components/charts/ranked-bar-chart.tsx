"use client";

import { Bar, BarChart, CartesianGrid, ErrorBar, LabelList, Tooltip, XAxis, YAxis } from "recharts";
import type { YAxisTickContentProps } from "recharts";
import { seriesColor } from "./series";
import { ChartTooltip } from "./chart-tooltip";
import { DeferUntilMounted } from "./defer-until-mounted";

export type RankedBarDatum = {
  key: string;
  label: string;
  /** A ratio in [0, 1], or null when the value is unknown (never zero). */
  value: number | null;
  ci95?: [number, number];
  n?: number;
};

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
const CATEGORY_WIDTH = 120;

type LabelProps = { x?: number; y?: number; width?: number; height?: number; value?: number | null; index?: number };

/**
 * Horizontal ranked bars for a single ratio metric (one series → slot 1, no legend).
 * Bars ≤ 24px, 4px rounded data-end, square at the baseline; one value label per
 * bar, placed past its CI whisker; optional 95% CI whiskers.
 * Unknown values draw no bar and are labelled "Unknown" at the baseline.
 */
export function RankedBarChart({ data, valueLabel }: { data: RankedBarDatum[]; valueLabel: string }) {
  const rows = data.map((d) => ({
    ...d,
    err: d.value !== null && d.ci95 ? [d.value - d.ci95[0], d.ci95[1] - d.value] : undefined,
  }));
  const height = rows.length * 44 + 36;

  return (
    <DeferUntilMounted height={height}>
      <BarChart
        layout="vertical"
        data={rows}
        responsive
        style={{ width: "100%", height }}
        margin={{ top: 4, right: 48, bottom: 4, left: 4 }}
        barCategoryGap={10}
      >
        <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
        <XAxis
          type="number"
          domain={[0, 1]}
          ticks={[0, 0.25, 0.5, 0.75, 1]}
          tickFormatter={pct}
          stroke="var(--chart-axis)"
          tick={{ fill: "var(--text-muted)", fontSize: 11 }}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="label"
          width={CATEGORY_WIDTH}
          stroke="var(--chart-axis)"
          tickLine={false}
          tick={(props: YAxisTickContentProps) => {
            const x = Number(props.x);
            const y = Number(props.y);
            const row = rows[props.index];
            return (
              <g>
                <text x={x - 8} y={y} textAnchor="end" dominantBaseline="central" fontSize={12} fill="var(--text)">
                  {String(props.payload.value)}
                </text>
                {row && row.value === null && (
                  <text x={x + 10} y={y} dominantBaseline="central" fontSize={12} fill="var(--text-subtle)">
                    Unknown
                  </text>
                )}
              </g>
            );
          }}
        />
        <Tooltip
          cursor={{ fill: "var(--surface-2)" }}
          content={
            <ChartTooltip
              render={(d: RankedBarDatum) => ({
                value: d.value === null ? "Unknown" : pct(d.value),
                label: d.label,
                detail: [
                  d.ci95 ? `95% CI ${pct(d.ci95[0])}–${pct(d.ci95[1])}` : null,
                  d.n !== undefined ? `n = ${d.n}` : null,
                  valueLabel,
                ],
              })}
            />
          }
        />
        <Bar dataKey="value" fill={seriesColor(0)} maxBarSize={24} radius={[0, 4, 4, 0]} isAnimationActive={false}>
          <ErrorBar dataKey="err" direction="x" width={6} strokeWidth={1.5} stroke="var(--text-muted)" />
          <LabelList
            dataKey="value"
            content={(props) => {
              const { x = 0, y = 0, width = 0, height = 0, value, index = 0 } = props as LabelProps;
              if (value === null || value === undefined) return null;
              // Bar width ∝ value, so the CI upper bound sits at width × (hi / value).
              const hi = rows[index]?.ci95?.[1];
              const end = hi !== undefined && value > 0 ? Number(width) * (hi / value) : Number(width);
              return (
                <text
                  x={Number(x) + end + 8}
                  y={Number(y) + Number(height) / 2}
                  dominantBaseline="central"
                  fontSize={12}
                  fill="var(--text)"
                  className="font-mono"
                >
                  {pct(value)}
                </text>
              );
            }}
          />
        </Bar>
      </BarChart>
    </DeferUntilMounted>
  );
}
