import { describe, expect, it } from "vitest";
import { BLUEPRINTS, EXAMPLE_TASKS, PILOT_STUDY, PUBLICATIONS, pilotRuns, registrySnapshot } from "./home";
import { TRACKED_SERVERS } from "./registry-snapshot-schema";

describe("homepage content", () => {
  it("has a blueprint for every example task", () => {
    expect(BLUEPRINTS.map((b) => b.exampleId).sort()).toEqual(EXAMPLE_TASKS.map((t) => t.id).sort());
  });

  it("keeps blueprints at capability level (candidate evidence only)", () => {
    for (const b of BLUEPRINTS) expect(b.evidence).toBe("candidate");
  });

  it("derives the pilot run count from its design", () => {
    expect(pilotRuns()).toBe(60);
    expect(PILOT_STUDY.status).toBe("in_preparation");
  });

  it("lists only publications backed by a published dataset", async () => {
    const { existsSync } = await import("node:fs");
    expect(PUBLICATIONS.length).toBeGreaterThan(0);
    for (const p of PUBLICATIONS) {
      expect(p.dataClass).not.toBe("synthetic_demo");
      for (const file of [p.dataset.json, p.dataset.csv, p.dataset.pdf].filter((f): f is string => Boolean(f))) {
        expect(existsSync(new URL(`../../public${file}`, import.meta.url)), file).toBe(true);
      }
      if (p.dataset.observedAt) {
        expect(Date.parse(p.publishedAt)).toBeGreaterThanOrEqual(Date.parse(p.dataset.observedAt));
      }
    }
  });
});

describe("registry snapshot", () => {
  it("is internally consistent", () => {
    const t = registrySnapshot.totals;
    expect(t.active + t.deprecated).toBeLessThanOrEqual(t.latestEntries);
    expect(t.withRemote + t.packageOnly).toBeLessThanOrEqual(t.active);
    expect(t.remoteAndPackage).toBeLessThanOrEqual(t.withRemote);
    expect(t.namespaces).toBeLessThanOrEqual(t.active);
  });

  it("covers every tracked pilot provider", () => {
    expect(registrySnapshot.tracked.map((s) => s.name)).toEqual(TRACKED_SERVERS.map((s) => s.name));
  });

  it("is attributed to the official registry over HTTPS", () => {
    expect(registrySnapshot.source.kind).toBe("official_mcp_registry");
    expect(registrySnapshot.source.url.startsWith("https://registry.modelcontextprotocol.io/")).toBe(true);
  });
});
