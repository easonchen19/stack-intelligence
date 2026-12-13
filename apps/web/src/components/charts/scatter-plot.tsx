"use client";

import { CartesianGrid, LabelList, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { MAX_ALL_PAIRS_SERIES, niceDomain, seriesColorMap } from "./series";
import { ChartTooltip } from "./chart-tooltip";
import { DeferUntilMounted } from "./defer-until-mounted";

export type ScatterPoint = { label: string; x: number; y: number; n?: number };
export type ScatterSeries = { key: string; label: string; points: ScatterPoint[] };

/** Serializable axis spec: formatter functions can't cross the server → client boundary. */
export type AxisUnit = "usd" | "score" | "ratio" | "seconds";
type Axis = { label: string; unit: AxisUnit; domain?: [number, number] };

const FORMAT: Record<AxisUnit, (v: number) => string> = {
  usd: (v) => `$${Number(v.toFixed(3))}`,
  score: (v) => v.toFixed(2),
  ratio: (v) => `${Math.round(v * 100)}%`,
  seconds: (v) => `${v.toFixed(1)}s`,
};

type Props = {
  series: ScatterSeries[];
  /** Stable key order for color assignment (defaults to series order). */
  seriesOrder?: string[];
  x: Axis;
  y: Axis;
};

function Dot(props: { cx?: number; cy?: number; fill?: string }) {
  const { cx = 0, cy = 0, fill } = props;
  return (
    <g>
      {/* Hit target ≥ 24px; visible mark ≥ 8px with a 2px surface ring. */}
      <circle cx={cx} cy={cy} r={12} fill="transparent" />
      <circle cx={cx} cy={cy} r={5} fill={fill} stroke="var(--chart-surface)" strokeWidth={2} />
    </g>
  );
}

/** Scatter plot, at most 3 series (all-pairs CVD cap). Points are direct-labelled sparingly. */
export function ScatterPlot({ series, seriesOrder, x: xAxis, y: yAxis }: Props) {
  const x = { ...xAxis, format: FORMAT[xAxis.unit] };
  const y = { ...yAxis, format: FORMAT[yAxis.unit] };
  const colors = seriesColorMap(seriesOrder ?? series.map((s) => s.key), MAX_ALL_PAIRS_SERIES);
  const xs = series.flatMap((s) => s.points.map((p) => p.x));
  const ys = series.flatMap((s) => s.points.map((p) => p.y));
  const xScale = niceDomain(xAxis.domain?.[0] ?? Math.min(...xs), xAxis.domain?.[1] ?? Math.max(...xs), 4);
  const yScale = niceDomain(yAxis.domain?.[0] ?? Math.min(...ys), yAxis.domain?.[1] ?? Math.max(...ys), 5);
  return (
    <DeferUntilMounted height={300}>
      <ScatterChart
        responsive
        style={{ width: "100%", height: 300 }}
        margin={{ top: 12, right: 64, bottom: 28, left: 8 }}
      >
        <CartesianGrid stroke="var(--chart-grid)" />
        <XAxis
          type="number"
          dataKey="x"
          name={x.label}
          domain={xScale.domain}
          ticks={xScale.ticks}
          tickFormatter={x.format}
          stroke="var(--chart-axis)"
          tick={{ fill: "var(--text-muted)", fontSize: 11 }}
          tickLine={false}
          label={{ value: x.label, position: "insideBottom", offset: -18, fill: "var(--text-muted)", fontSize: 11 }}
        />
        <YAxis
          type="number"
          dataKey="y"
          name={y.label}
          domain={yScale.domain}
          ticks={yScale.ticks}
          tickFormatter={y.format}
          stroke="var(--chart-axis)"
          tick={{ fill: "var(--text-muted)", fontSize: 11 }}
          tickLine={false}
          width={48}
          label={{
            value: y.label,
            angle: -90,
            position: "insideLeft",
            offset: 4,
            fill: "var(--text-muted)",
            fontSize: 11,
            dy: 40,
          }}
        />
        <ZAxis range={[64, 64]} />
        <Tooltip
          cursor={false}
          content={
            <ChartTooltip
              render={(p: ScatterPoint & { seriesLabel: string; color: string }) => ({
                value: `${y.format(p.y)} · ${x.format(p.x)}`,
                label: `${p.label} (${p.seriesLabel})`,
                color: p.color,
                detail: [p.n !== undefined ? `n = ${p.n}` : null],
              })}
            />
          }
        />
        {series.map((s) => {
          const color = colors.get(s.key)!;
          return (
            <Scatter
              key={s.key}
              name={s.label}
              data={s.points.map((p) => ({ ...p, seriesLabel: s.label, color }))}
              fill={color}
              shape={<Dot />}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="label"
                content={(props) => {
                  const { x = 0, y = 0, value } = props as { x?: number | string; y?: number | string; value?: string };
                  // Plain <text>: never wrapped or clipped by Recharts' width heuristics.
                  return (
                    <text
                      x={Number(x) + 9}
                      y={Number(y)}
                      dominantBaseline="central"
                      fontSize={11}
                      fill="var(--text-muted)"
                      style={{ whiteSpace: "pre" }}
                    >
                      {value}
                    </text>
                  );
                }}
              />
            </Scatter>
          );
        })}
      </ScatterChart>
    </DeferUntilMounted>
  );
}
