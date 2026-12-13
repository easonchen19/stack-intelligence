/**
 * Categorical series colors (dataviz method). Slots are assigned in fixed
 * order and follow the entity, never its rank: callers pass a stable key list
 * so filtering never repaints survivors. There is no 9th color.
 */
export const MAX_SERIES = 8;
/** Scatter/bubble forms put every pair side by side: only 3 slots pass all-pairs CVD checks. */
export const MAX_ALL_PAIRS_SERIES = 3;

export function seriesColor(slot: number): string {
  if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_SERIES) {
    throw new Error(`Series slot ${slot} out of range: fold extra series into "Other" or use small multiples`);
  }
  return `var(--series-${slot + 1})`;
}

/** Stable entity → color mapping from a fixed key order. */
export function seriesColorMap(keys: readonly string[], limit = MAX_SERIES): Map<string, string> {
  if (keys.length > limit) {
    throw new Error(`${keys.length} series exceeds the limit of ${limit} for this chart form`);
  }
  return new Map(keys.map((key, i) => [key, seriesColor(i)]));
}

export function niceTicks(max: number, count = 5): number[] {
  if (!(max > 0)) return [0];
  const raw = max / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(Number(v.toFixed(10)));
  if (ticks[ticks.length - 1]! < max) ticks.push(Number((ticks[ticks.length - 1]! + step).toFixed(10)));
  return ticks;
}

function niceStep(range: number, count: number): number {
  const raw = range / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
}

/** Round domain and evenly stepped ticks covering [min, max] (axes need not start at zero). */
export function niceDomain(min: number, max: number, count = 5): { domain: [number, number]; ticks: number[] } {
  if (!(max > min)) return { domain: [min, min + 1], ticks: [min, min + 1] };
  const step = niceStep(max - min, count);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step * 0.001; v += step) ticks.push(Number(v.toFixed(10)));
  return { domain: [Number(lo.toFixed(10)), Number(hi.toFixed(10))], ticks };
}
