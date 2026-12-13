import { describe, expect, it } from "vitest";
import { internalRoutesEnabled } from "./internal-routes";

describe("internal routes gate", () => {
  it("is closed in production unless explicitly enabled", () => {
    expect(internalRoutesEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(internalRoutesEnabled({ NODE_ENV: "production", SI_INTERNAL_ROUTES: "true" })).toBe(false);
    expect(internalRoutesEnabled({ NODE_ENV: "production", SI_INTERNAL_ROUTES: "1" })).toBe(true);
    expect(internalRoutesEnabled({ NODE_ENV: "development" })).toBe(true);
  });
});
