import { describe, expect, it } from "vitest";
import { redactAnalyticsUrl } from "./analytics-redact";

describe("redactAnalyticsUrl", () => {
  it("drops what visitors typed in query strings", () => {
    expect(
      redactAnalyticsUrl("https://optivio.dev/builder?intent=research%20my%20competitor&example=deep-research"),
    ).toBe("https://optivio.dev/builder");
    expect(redactAnalyticsUrl("https://optivio.dev/explore?q=github&page=2")).toBe("https://optivio.dev/explore");
  });

  it("keeps campaign tags only", () => {
    expect(redactAnalyticsUrl("https://optivio.dev/research?utm_source=linkedin&utm_campaign=launch&q=secret")).toBe(
      "https://optivio.dev/research?utm_source=linkedin&utm_campaign=launch",
    );
  });

  it("collapses saved-stack IDs", () => {
    expect(redactAnalyticsUrl("https://optivio.dev/stacks/abc123def")).toBe("https://optivio.dev/stacks/[id]");
    expect(redactAnalyticsUrl("https://optivio.dev/stacks/abc123/edit?x=1")).toBe(
      "https://optivio.dev/stacks/[id]/edit",
    );
    expect(redactAnalyticsUrl("https://optivio.dev/stacks")).toBe("https://optivio.dev/stacks");
  });

  it("removes fragments and credentials", () => {
    expect(redactAnalyticsUrl("https://user:pw@optivio.dev/methodology#evidence")).toBe(
      "https://optivio.dev/methodology",
    );
  });

  it("never reports API or internal routes, or unparsable URLs", () => {
    expect(redactAnalyticsUrl("https://optivio.dev/api/health")).toBeNull();
    expect(redactAnalyticsUrl("https://optivio.dev/dev/components")).toBeNull();
    expect(redactAnalyticsUrl("not a url")).toBeNull();
  });

  it("leaves ordinary pages unchanged", () => {
    expect(redactAnalyticsUrl("https://optivio.dev/explore/ai.exa/exa")).toBe("https://optivio.dev/explore/ai.exa/exa");
  });
});
