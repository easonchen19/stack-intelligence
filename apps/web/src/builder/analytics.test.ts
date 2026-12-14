import { GrowthEvent } from "@stack-intel/contracts";
import { describe, expect, it } from "vitest";
import { builderEvents } from "./analytics";
import { parseBuilderState } from "./state";
import type { Recommendation } from "./types";

const rec = {
  picks: [{}, {}],
  coverage: [
    { capability: "web-search", required: true, coveredBy: "a" },
    { capability: "storage", required: true, coveredBy: null },
    { capability: "email", required: false, coveredBy: null },
  ],
  engine: "rules-v1",
} as unknown as Recommendation;

const valid = (name: string, props: object) =>
  GrowthEvent.safeParse({
    name,
    occurredAt: "2026-12-14T00:00:00.000Z",
    anonymousId: "anon_abcdefabcdef12",
    path: "/builder",
    props,
  }).success;

describe("builder funnel events", () => {
  it("send nothing without an objective", () => {
    expect(builderEvents(parseBuilderState({}), rec)).toEqual([]);
  });

  it("report an objective and a recommendation, without the objective text", () => {
    const events = builderEvents(parseBuilderState({ intent: "track competitor pricing for acme" }), rec);
    expect(events.map((e) => e.name)).toEqual(["intent_submitted", "recommendation_generated"]);
    expect(events[1]!.props).toMatchObject({ source: "custom", servers: 2, required_total: 2, required_covered: 1 });
    expect(JSON.stringify(events)).not.toContain("acme");
    for (const e of events) expect(valid(e.name, e.props)).toBe(true);
  });

  it("report customisation as stack_customized", () => {
    const events = builderEvents(parseBuilderState({ intent: "x", priority: "cost", drop: "web-extraction" }), rec);
    expect(events[0]).toEqual({ name: "stack_customized", props: { source: "custom", changes: 2 } });
    expect(valid(events[0]!.name, events[0]!.props)).toBe(true);
  });
});
