import { describe, expect, it } from "vitest";
import { siteUrl } from "./site";

describe("siteUrl", () => {
  it("prefers an explicit site URL, then the Vercel production URL, then localhost", () => {
    expect(
      siteUrl({ NEXT_PUBLIC_SITE_URL: "https://example.org", VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" }).href,
    ).toBe("https://example.org/");
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" }).href).toBe("https://x.vercel.app/");
    expect(siteUrl({}).href).toBe("http://localhost:3000/");
  });
});
