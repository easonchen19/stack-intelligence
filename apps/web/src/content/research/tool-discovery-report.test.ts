import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import contentData from "./data/agent-tool-discovery-2026-12.json";
import { PUBLICATIONS } from "./publications";
import {
  formatTokens,
  hitRate,
  sweepAt,
  tokenIncrease,
  ToolDiscoveryData,
  toolDiscovery,
  toolDiscoveryCsv,
} from "./tool-discovery-report";

const publicPath = (path: string) => new URL(`../../../public${path}`, import.meta.url);
const pub = PUBLICATIONS.find((p) => p.slug === "how-ai-agents-discover-and-select-tools")!;

describe("tool discovery technical note", () => {
  it("serves the same data the page shows, and the PDF as published (v1.0)", () => {
    expect(JSON.parse(readFileSync(publicPath(pub.dataset.json), "utf8"))).toEqual(contentData);
    expect(readFileSync(publicPath(pub.dataset.csv), "utf8")).toBe(toolDiscoveryCsv());
    const pdf = readFileSync(publicPath(pub.dataset.pdf!));
    expect(createHash("sha256").update(pdf).digest("hex").startsWith("098a50cde6a813b004b0")).toBe(true);
  });

  it("reproduces every figure printed in the PDF", () => {
    expect(tokenIncrease(10, 20)).toBe("95.9%");
    expect(formatTokens(sweepAt(10).medianDefinitionTokens)).toBe("2,193");
    expect(formatTokens(sweepAt(20).medianDefinitionTokens)).toBe("4,296.5");
    expect(sweepAt(10).targetsFound).toBe(16);
    expect(sweepAt(20).targetsFound).toBe(16);
    expect(toolDiscovery.sweep.rows.map((r) => hitRate(r.targetsFound))).toEqual([
      "33.3%",
      "41.7%",
      "54.2%",
      "66.7%",
      "66.7%",
      "83.3%",
    ]);
    expect(toolDiscovery.metadata.rows.map((r) => hitRate(r.targetsFound))).toEqual([
      "20.8%",
      "54.2%",
      "54.2%",
      "54.2%",
    ]);
  });

  it("rejects data whose design or tables don't reconcile", () => {
    const observations = structuredClone(contentData);
    observations.design.observations += 1;
    expect(ToolDiscoveryData.safeParse(observations).success).toBe(false);
    const disagree = structuredClone(contentData);
    disagree.metadata.rows[2]!.targetsFound = 12;
    expect(ToolDiscoveryData.safeParse(disagree).success).toBe(false);
    const tooMany = structuredClone(contentData);
    tooMany.sweep.rows[5]!.targetsFound = 25;
    expect(ToolDiscoveryData.safeParse(tooMany).success).toBe(false);
  });

  it("is labelled an offline experiment with no stated observation date", () => {
    expect(pub.dataClass).toBe("controlled_experiment");
    expect(pub.dataset.observedAt).toBeUndefined();
    expect(pub.abstract).toContain("No tool or model was invoked");
  });
});
