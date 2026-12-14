import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import contentData from "./data/mcp-registry-2026-12.json";
import { PUBLICATIONS } from "./publications";
import { registryData, registryFindings, versionQuarters } from "./registry-report";
import { pct, RegistryReportData, share, toCsv } from "./registry-report-schema";

const publicFile = (path: string) => readFileSync(new URL(`../../../public${path}`, import.meta.url), "utf8");

describe("registry report dataset", () => {
  it("is the same data the public downloads serve", () => {
    const pub = PUBLICATIONS.find((p) => p.slug === "state-of-the-mcp-registry-december-2026")!;
    expect(JSON.parse(publicFile(pub.dataset.json))).toEqual(contentData);
    expect(publicFile(pub.dataset.csv)).toBe(toCsv(registryData));
    expect(pub.dataset.observedAt).toBe(registryData.snapshot.observedAt);
  });

  it("rejects data whose tables don't add up", () => {
    const broken = structuredClone(contentData);
    broken.access.remoteOnly += 1;
    expect(RegistryReportData.safeParse(broken).success).toBe(false);
    const months = structuredClone(contentData);
    months.recency.byMonth[0]!.servers += 1;
    expect(RegistryReportData.safeParse(months).success).toBe(false);
  });

  it("is attributed to the official registry and cites its ingestion runs", () => {
    expect(registryData.snapshot.source.url.startsWith("https://registry.modelcontextprotocol.io")).toBe(true);
    expect(registryData.snapshot.runs.some((r) => r.mode === "full")).toBe(true);
  });
});

describe("registry report findings", () => {
  it("compute every figure from the dataset", () => {
    const f = Object.fromEntries(registryFindings().map((x) => [x.id, x]));
    const d = registryData;
    expect(f["remote-first"]!.figure).toBe(pct(share(d.access.remote, d.totals.active)));
    expect(f["churn"]!.figure).toBe(pct(share(d.recency.last30Days, d.totals.active)));
    expect(f["names"]!.figure).toBe(
      `${d.providers.reduce((s, p) => s + p.thirdParty, 0).toLocaleString("en-US")} : ${d.providers
        .reduce((s, p) => s + p.own, 0)
        .toLocaleString("en-US")}`,
    );
  });

  it("follow the data when it changes", () => {
    const changed = structuredClone(registryData);
    changed.access.remoteOnly -= 1000;
    changed.access.remote -= 1000;
    changed.access.packagesOnly += 1000;
    changed.access.packages += 1000;
    const before = registryFindings()[0]!.figure;
    expect(registryFindings(changed)[0]!.figure).not.toBe(before);
  });

  it("group version dates into quarters that cover every active server", () => {
    const quarters = versionQuarters();
    expect(quarters.reduce((s, q) => s + q.servers, 0)).toBe(registryData.totals.active);
  });
});

describe("percent formatting", () => {
  it("uses one decimal below 10% and whole numbers above", () => {
    expect(pct(0.0183)).toBe("1.8%");
    expect(pct(0.7098)).toBe("71%");
    expect(pct(0)).toBe("0%");
    expect(share(1, 0)).toBe(0);
  });
});
