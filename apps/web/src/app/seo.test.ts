import { afterEach, describe, expect, it, vi } from "vitest";
import { shareUrls } from "@/components/seo/share-links";
import { contactEmail, indexingAllowed } from "@/lib/site";

afterEach(() => vi.unstubAllEnvs());

describe("indexing gate", () => {
  it("is off unless explicitly enabled", () => {
    expect(indexingAllowed({})).toBe(false);
    expect(indexingAllowed({ SI_ALLOW_INDEXING: "true" })).toBe(false);
    expect(indexingAllowed({ SI_ALLOW_INDEXING: "1" })).toBe(true);
  });

  it("robots.txt disallows everything before launch, and only private areas after", async () => {
    vi.stubEnv("SI_ALLOW_INDEXING", "");
    const robots = (await import("./robots")).default;
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
    vi.stubEnv("SI_ALLOW_INDEXING", "1");
    const live = robots();
    expect(live.rules).toMatchObject({ allow: "/" });
    expect(JSON.stringify(live.rules)).toContain("/api/");
    expect(live.sitemap).toMatch(/\/sitemap\.xml$/);
  });
});

describe("sitemap", () => {
  it("lists indexable pages only", async () => {
    const urls = (await import("./sitemap")).default().map((e) => new URL(e.url).pathname);
    expect(urls).toContain("/research/state-of-the-mcp-registry-december-2026");
    expect(urls).toContain("/methodology");
    for (const p of urls) expect(p).not.toMatch(/^\/(builder|api|dev|explore\/.+|tools\/|publishers\/(?!submit$))/);
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe("share links and contact", () => {
  it("encode the public URL and title for each network", () => {
    const s = shareUrls("https://example.com/research/a?b=1", "A & B");
    expect(s.linkedin).toBe(
      "https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fexample.com%2Fresearch%2Fa%3Fb%3D1",
    );
    expect(s.x).toContain("text=A%20%26%20B");
  });

  it("shows a contact address only when a valid one is configured", () => {
    expect(contactEmail({})).toBeNull();
    expect(contactEmail({ NEXT_PUBLIC_CONTACT_EMAIL: "not an email" })).toBeNull();
    expect(contactEmail({ NEXT_PUBLIC_CONTACT_EMAIL: "hello@example.com" })).toBe("hello@example.com");
  });
});
