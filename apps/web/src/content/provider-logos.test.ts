import { describe, expect, it } from "vitest";
import { PROVIDER_LOGOS } from "./provider-logos";
import verified from "./provider-logos.verified.json";

describe("provider logos", () => {
  it("every logo has an active, verified server in the latest registry check", () => {
    for (const logo of Object.values(PROVIDER_LOGOS)) {
      const record = verified.servers.find((s) => s.name === logo.server);
      expect(record, logo.provider).toMatchObject({ found: true, status: "active" });
    }
  });

  it("each server is published under the provider's own namespace", () => {
    for (const logo of Object.values(PROVIDER_LOGOS)) {
      const namespace = logo.server.split("/")[0];
      const expected =
        logo.owner.verification === "github"
          ? `io.github.${logo.owner.identity}`
          : logo.owner.identity.split(".").reverse().join(".");
      expect(namespace, logo.provider).toBe(expected);
    }
  });

  it("the registry check is recent enough to trust (re-run logos:verify)", () => {
    const ageDays = (Date.now() - Date.parse(verified.observedAt)) / 86_400_000;
    expect(ageDays).toBeLessThan(120);
  });

  it("glyphs are plain SVG path data", () => {
    for (const logo of Object.values(PROVIDER_LOGOS)) {
      expect(logo.path).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/);
      expect(logo.hex).toMatch(/^[0-9A-F]{6}$/);
    }
  });
});
