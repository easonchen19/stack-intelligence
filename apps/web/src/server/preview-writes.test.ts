import { describe, expect, it } from "vitest";
import { previewWritesBlocked } from "./preview-writes";

describe("previewWritesBlocked", () => {
  it("blocks visitor writes on preview deployments by default", () => {
    expect(previewWritesBlocked({ VERCEL_ENV: "preview" })).toBe(true);
    expect(previewWritesBlocked({ VERCEL_ENV: "preview", SI_PREVIEW_DB_ISOLATED: "0" })).toBe(true);
    expect(previewWritesBlocked({ VERCEL_ENV: "preview", SI_PREVIEW_DB_ISOLATED: "true" })).toBe(true);
  });

  it("allows them once previews have their own database", () => {
    expect(previewWritesBlocked({ VERCEL_ENV: "preview", SI_PREVIEW_DB_ISOLATED: "1" })).toBe(false);
  });

  it("never blocks production, development or local runs", () => {
    expect(previewWritesBlocked({ VERCEL_ENV: "production" })).toBe(false);
    expect(previewWritesBlocked({ VERCEL_ENV: "development" })).toBe(false);
    expect(previewWritesBlocked({})).toBe(false);
  });
});
