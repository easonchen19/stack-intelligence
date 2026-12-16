import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import contentData from "./data/tool-selection-2026-12.json";
import { PUBLICATIONS } from "./publications";
import {
  e08,
  e10,
  pct0,
  points,
  pointsRange,
  pValue,
  selectionTest,
  ToolSelectionData,
  toolSelection,
  usd4,
} from "./tool-selection-report";

const publicPath = (path: string) => new URL(`../../../public${path}`, import.meta.url);
const pub = PUBLICATIONS.find((p) => p.slug === "how-an-ai-agent-chooses-between-look-alike-tools")!;
const d = toolSelection;

/** The lab's CSV export, as section.key → [value, low, high, note]. */
function csvValues() {
  const lines = readFileSync(publicPath(pub.dataset.csv), "utf8").trim().split("\n");
  expect(lines[0]).toBe("section,key,value,low,high,note");
  const out = new Map<string, string[]>();
  for (const line of lines.slice(1)) {
    const [section, key, ...rest] = splitCsvLine(line);
    out.set(`${section}.${key}`, rest);
  }
  return out;
}

/** One CSV record: fields may be quoted (the E09 condition ids contain commas), with "" for a literal quote. */
function splitCsvLine(line: string) {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      fields.push(field);
      field = "";
    } else field += ch;
  }
  fields.push(field);
  return fields;
}

describe("tool selection note", () => {
  it("serves the same JSON the page shows, and a CSV that agrees with it", () => {
    expect(pub.body).toBe("tool-selection");
    expect(pub.dataClass).toBe("controlled_experiment");
    expect(JSON.parse(readFileSync(publicPath(pub.dataset.json), "utf8"))).toEqual(contentData);
    const csv = csvValues();
    expect(Number(csv.get("run.requests")![0])).toBe(d.run.requests);
    expect(Number(csv.get("run.spentUsd")![0])).toBe(d.run.spentUsd);
    for (const exp of ["e08", "e09", "e10"] as const) {
      for (const c of d[exp].conditions) {
        const [v, lo, hi] = csv.get(`${exp}_correct.${c.id}`)!.map(Number);
        expect([v, lo, hi]).toEqual([c.correct.value, c.correct.low, c.correct.high]);
        expect(Number(csv.get(`${exp}_correct_when_target_shown.${c.id}`)![0])).toBe(c.correctWhenShown);
      }
    }
    for (const t of d.tests) expect(Number(csv.get(`paired_test.${t.id}`)![0])).toBe(t.diff);
  });

  it("states the run and the headline figures the page and summary quote", () => {
    expect(d.status).toBe("measured");
    expect(d.run).toMatchObject({ model: "claude-haiku-5-5", requests: 1200, successful: 1200, errors: 0, retries: 0 });
    expect(d.run.spentUsd).toBeCloseTo(1.3958, 4);
    expect(d.run.spentUsdStandardRateOnly).toBeCloseTo(1.1209, 4);
    expect(d.design.tasks).toBe(50);
    expect(pct0(e08(5, "unrelated").correct.value)).toBe("96%");
    expect(pct0(e08(5, "similar").correct.value)).toBe("60%");
    expect(e08(5, "similar").sameCapability.value).toBe(0.92);
    expect(pct0(e10("full_enabled").correct.value)).toBe("50%");
    expect(pct0(e10("full_inventory").correct.value)).toBe("36%");
    expect(e10("full_inventory").promptTokensMax).toBeGreaterThan(d.run.longPrompt!.aboveTokens);
    expect(selectionTest("E10_full_inventory_vs_full_enabled").pHolm).toBeGreaterThan(0.05);
    for (const n of [5, 10, 20, 50]) expect(selectionTest(`E08_N${n}_similar_vs_unrelated`).pHolm).toBeLessThan(0.01);
    expect(pub.summary).toContain("96%");
    expect(pub.summary).toContain("60%");
  });

  it("formats rates, differences and p-values for reading", () => {
    expect(points(-0.36)).toBe("−36 points");
    expect(points(0.08)).toBe("+8 points");
    expect(points(0)).toBe("0 points");
    expect(points(0.01)).toBe("+1 point");
    expect(pointsRange(-0.5, -0.22)).toBe("−50 to −22");
    expect(pointsRange(-0.105, 0.005)).toBe("−10.5 to +0.5");
    expect(pValue(0.13094)).toBe("0.13");
    expect(pValue(0.0002)).toBe("< 0.001");
    expect(usd4(0.006872)).toBe("$0.0069");
  });

  it("rejects data that doesn't reconcile", () => {
    const rate = structuredClone(contentData);
    rate.e08.conditions[0]!.correct.value = 0.99;
    expect(ToolSelectionData.safeParse(rate).success).toBe(false);

    const test = structuredClone(contentData);
    test.tests[0]!.diff = -0.1;
    expect(ToolSelectionData.safeParse(test).success).toBe(false);

    const spend = structuredClone(contentData);
    spend.run.spentUsd = 2;
    expect(ToolSelectionData.safeParse(spend).success).toBe(false);

    const stops = structuredClone(contentData);
    stops.run.stopReasons.tool_use += 1;
    expect(ToolSelectionData.safeParse(stops).success).toBe(false);

    const shown = structuredClone(contentData);
    shown.e10.conditions[0]!.targetShownTasks += 1;
    expect(ToolSelectionData.safeParse(shown).success).toBe(false);

    const status = structuredClone(contentData) as Record<string, unknown>;
    status.status = "modelled";
    expect(ToolSelectionData.safeParse(status).success).toBe(false);
  });
});
