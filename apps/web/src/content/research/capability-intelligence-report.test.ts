import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import contentData from "./data/agent-capability-intelligence-2026-12.json";
import {
  CapabilityIntelligenceData,
  capabilityIntelligence,
  finding,
  parentLabel,
  pct1,
  pp,
  retrievalRow,
} from "./capability-intelligence-report";
import { PUBLICATIONS } from "./publications";

const publicPath = (path: string) => new URL(`../../../public${path}`, import.meta.url);
const pub = PUBLICATIONS.find((p) => p.slug === "agent-capability-intelligence-supply-demand-discovery")!;
const d = capabilityIntelligence;

/** The lab's CSV export, as section → key → value. */
function csvValues() {
  const lines = readFileSync(publicPath(pub.dataset.csv), "utf8").trim().split("\n");
  expect(lines[0]).toBe("section,key,value,low,high,note");
  const out = new Map<string, string>();
  for (const line of lines.slice(1)) {
    const [section, key, value] = line.split(",");
    out.set(`${section}.${key}`, value!);
  }
  return out;
}

describe("agent capability intelligence report", () => {
  it("serves the same JSON the page shows, and a CSV that agrees with it", () => {
    expect(JSON.parse(readFileSync(publicPath(pub.dataset.json), "utf8"))).toEqual(contentData);
    const csv = csvValues();
    expect(Number(csv.get("supply.observedToolRecords"))).toBe(d.supply.observedToolRecords);
    expect(Number(csv.get("supply.toolIdentities"))).toBe(d.supply.toolIdentities);
    expect(Number(csv.get("demand.tasks"))).toBe(d.demand.tasks);
    expect(Number(csv.get("alignment.referencedTools"))).toBe(d.alignment.referencedTools);
    for (const row of d.retrieval.k10) expect(Number(csv.get(`retrieval_B_k10.${row.method}`))).toBe(row.recall);
  });

  it("publishes the dashboard and points at the lab's code", () => {
    const html = readFileSync(publicPath(pub.dataset.dashboard!), "utf8");
    expect(html.startsWith("<!DOCTYPE html>") || html.startsWith("<!doctype html>")).toBe(true);
    expect(pub.dataset.code).toMatch(/^https:\/\/github\.com\/.+\/tree\/main\/research\/agent-capability-lab$/);
  });

  it("states the headline figures the page and the lab's ledger agree on", () => {
    const best = d.retrieval.k10[0]!;
    expect(best.method).toBe("capability_aware");
    expect(pct1(best.recall)).toBe("28.7%");
    expect(pct1(retrievalRow(d.retrieval.catalog.k10, best.method).recall)).toBe("4.5%");
    expect(pct1(d.demand.crossServerTasks / d.demand.tasks)).toBe("99.0%");
    expect(Number(finding("F04").numerator)).toBe(d.demand.toolsNeverCalled);
    expect(Number(finding("F05").numerator)).toBe(d.demand.crossServerTasks);
    expect(Number(finding("F07").numerator)).toBe(d.alignment.verified);
    expect(Number(finding("F10").numerator)).toBe(d.supply.serversChanged);
    expect(pp(d.retrieval.hypotheses.find((h) => h.id === "H2")!.diff)).toBe("−3.9 pp");
    expect(parentLabel("information_retrieval")).toBe("Information retrieval");
  });

  it("keeps its own dataset free of model results (they are published separately)", () => {
    expect(d.inference.status).toBe("not_run");
  });

  it("rejects data that doesn't reconcile", () => {
    const streams = structuredClone(contentData);
    streams.supply.streams[0]!.toolRecords += 1;
    expect(CapabilityIntelligenceData.safeParse(streams).success).toBe(false);

    const alignment = structuredClone(contentData);
    alignment.alignment.verified += 1;
    expect(CapabilityIntelligenceData.safeParse(alignment).success).toBe(false);

    const interval = structuredClone(contentData);
    interval.retrieval.k10[0]!.recallHigh = interval.retrieval.k10[0]!.recall - 0.01;
    expect(CapabilityIntelligenceData.safeParse(interval).success).toBe(false);

    const verdict = structuredClone(contentData);
    verdict.retrieval.hypotheses[3]!.supported = true;
    expect(CapabilityIntelligenceData.safeParse(verdict).success).toBe(false);

    const means = structuredClone(contentData);
    means.retrieval.hypotheses[0]!.meanA = 0.3;
    means.retrieval.hypotheses[0]!.diff = 0.3 - means.retrieval.hypotheses[0]!.meanB;
    expect(CapabilityIntelligenceData.safeParse(means).success).toBe(false);
  });
});
