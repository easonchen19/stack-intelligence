import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import contentData from "./data/tool-exposure-cost-2026-12.json";
import { PUBLICATIONS } from "./publications";
import { costOf, strategy, times, ToolExposureCostData, toolExposureCost, usd } from "./tool-exposure-cost-report";

const publicPath = (path: string) => new URL(`../../../public${path}`, import.meta.url);
const pub = PUBLICATIONS.find((p) => p.slug === "what-it-costs-to-show-an-agent-its-tools")!;
const d = toolExposureCost;

/** The lab's CSV export, as section.key → [value, low, high]. */
function csvValues() {
  const lines = readFileSync(publicPath(pub.dataset.csv), "utf8").trim().split("\n");
  expect(lines[0]).toBe("section,key,value,low,high,note");
  const out = new Map<string, string[]>();
  for (const line of lines.slice(1)) {
    const [section, key, ...rest] = line.split(",");
    out.set(`${section}.${key}`, rest);
  }
  return out;
}

describe("tool exposure cost note", () => {
  it("serves the same JSON the page shows, and a CSV that agrees with it", () => {
    expect(pub.body).toBe("tool-exposure-cost");
    expect(JSON.parse(readFileSync(publicPath(pub.dataset.json), "utf8"))).toEqual(contentData);
    const csv = csvValues();
    expect(Number(csv.get("exposure.tasks")![0])).toBe(d.exposure.tasks);
    expect(Number(csv.get("exposure.inventoryTokens")![0])).toBe(d.exposure.inventoryTokens);
    for (const s of d.exposure.strategies) {
      const [mean, lo, hi] = csv.get(`tokens_per_task_mean.${s.id}`)!.map(Number);
      expect([mean, lo, hi]).toEqual([s.perTaskMean, s.perTaskMeanLow, s.perTaskMeanHigh]);
      expect(Number(csv.get(`recall.${s.id}`)![0])).toBe(s.recall);
      for (const c of s.costs)
        expect(Number(csv.get(`usd_per_1000_tasks.${s.id}:${c.model}`)![0])).toBe(c.usdPer1000Tasks);
    }
    expect(Number(csv.get("overlap.distinctCapabilityStacks")![0])).toBe(d.overlap.distinctCapabilityStacks);
  });

  it("states the headline figures the page and summary quote", () => {
    const all = strategy("all_220");
    const own = strategy("task_enabled");
    const top10 = strategy("top_10");
    expect(d.status).toBe("modelled");
    expect(d.exposure.inventoryTools).toBe(220);
    expect(d.exposure.tasks).toBe(400);
    expect(times(all.ratioToTaskEnabled)).toBe("15.9×");
    expect(usd(costOf(all, "claude-opus-5-5"))).toBe("$1,337");
    expect(usd(costOf(own, "claude-opus-5-5"))).toBe("$83.84");
    expect(top10.recall).toBeCloseTo(0.2865, 4);
    expect(d.exposure.turns.median).toBe(6);
    expect(d.overlap.minProviders).toBe(131);
    expect(d.overlap.alternatives).toMatchObject({ referenceTools: 106, cos08: 89, cos09: 48 });
    expect(pub.summary).toContain("15.9×");
    expect(pub.summary).toContain("28.7%");
    // Costs follow from tokens and prices alone.
    const opus = d.models.find((m) => m.id === "claude-opus-5-5")!;
    expect(costOf(all, opus.id)).toBeCloseTo((all.perTaskMean * opus.inputUsdPerMTok) / 1000, 2);
  });

  it("formats money and multiples for reading", () => {
    expect(usd(1336.73)).toBe("$1,337");
    expect(usd(33.42)).toBe("$33.42");
    expect(usd(2.1)).toBe("$2.10");
    expect(times(1.2544)).toBe("1.3×");
  });

  it("rejects data that doesn't reconcile", () => {
    const bad = structuredClone(contentData);
    bad.exposure.strategies[0]!.costs[0]!.usdPer1000Tasks *= 2;
    expect(ToolExposureCostData.safeParse(bad).success).toBe(false);

    const ratio = structuredClone(contentData);
    ratio.exposure.strategies[1]!.ratioToTaskEnabled = 9;
    expect(ToolExposureCostData.safeParse(ratio).success).toBe(false);

    const tiers = structuredClone(contentData);
    tiers.exposure.definitionTiers.nameOnly += 1;
    expect(ToolExposureCostData.safeParse(tiers).success).toBe(false);

    const lift = structuredClone(contentData);
    lift.overlap.cooccurrence[0]!.tasksBoth += 10;
    expect(ToolExposureCostData.safeParse(lift).success).toBe(false);

    const status = structuredClone(contentData) as Record<string, unknown>;
    status.status = "measured";
    expect(ToolExposureCostData.safeParse(status).success).toBe(false);
  });
});
