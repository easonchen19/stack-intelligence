import { describe, expect, it } from "vitest";
import { niceDomain, niceTicks, seriesColor, seriesColorMap } from "./series";

describe("niceDomain", () => {
  it("rounds a non-zero domain to clean, even steps", () => {
    expect(niceDomain(0.017, 0.044, 4)).toEqual({ domain: [0.01, 0.05], ticks: [0.01, 0.02, 0.03, 0.04, 0.05] });
    expect(niceDomain(0.5, 1, 5)).toEqual({ domain: [0.5, 1], ticks: [0.5, 0.6, 0.7, 0.8, 0.9, 1] });
  });
});

describe("series colors", () => {
  it("assigns fixed slots and never generates a ninth color", () => {
    expect(seriesColor(0)).toBe("var(--series-1)");
    expect(seriesColor(7)).toBe("var(--series-8)");
    expect(() => seriesColor(8)).toThrow(/Other/);
  });

  it("keeps an entity's color stable regardless of which entities are shown", () => {
    const keys = ["stack-a", "stack-b", "stack-c"];
    const all = seriesColorMap(keys);
    expect(all.get("stack-c")).toBe("var(--series-3)");
  });

  it("enforces the all-pairs cap for scatter plots", () => {
    expect(() => seriesColorMap(["a", "b", "c", "d"], 3)).toThrow(/limit of 3/);
  });
});

describe("niceTicks", () => {
  it("produces round ticks that cover the max", () => {
    expect(niceTicks(7.2)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(niceTicks(0)).toEqual([0]);
  });
});
