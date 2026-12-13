import { describe, expect, it } from "vitest";
import { FEATURES, isLive, navItems } from "./features";

describe("feature registry", () => {
  it("has unique ids and hrefs", () => {
    expect(new Set(FEATURES.map((f) => f.id)).size).toBe(FEATURES.length);
    expect(new Set(FEATURES.map((f) => f.href)).size).toBe(FEATURES.length);
  });

  it("never exposes non-live features in navigation", () => {
    for (const slot of ["primary", "secondary"] as const) {
      for (const item of navItems(slot)) expect(item.availability).toBe("live");
    }
  });

  it("keeps functional-MVP surfaces out of the public build until verified", () => {
    // Flip these deliberately, with release-checklist evidence, never by default.
    expect(isLive("signin")).toBe(false);
    expect(isLive("workspace")).toBe(false);
    expect(isLive("gateway")).toBe(false);
  });
});

describe("footer groups", () => {
  it("contain only live features and omit empty groups", async () => {
    const { footerGroups } = await import("./features");
    for (const group of footerGroups()) {
      expect(group.items.length).toBeGreaterThan(0);
      for (const item of group.items) expect(item.availability).toBe("live");
    }
  });
});
