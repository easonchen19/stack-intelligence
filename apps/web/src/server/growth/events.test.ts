import { describe, expect, it } from "vitest";
import { anonymousId, ClientEventBody, cleanPath, optedOut, toGrowthEvent } from "./events";

const headers = (h: Record<string, string> = {}) =>
  new Headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "test-agent", ...h });
const body = (over: Partial<ClientEventBody> = {}): ClientEventBody => ({
  name: "research_viewed",
  path: "/research",
  ...over,
});

describe("growth events", () => {
  it("honours Do Not Track and Global Privacy Control", () => {
    expect(optedOut(headers({ dnt: "1" }))).toBe(true);
    expect(optedOut(headers({ "sec-gpc": "1" }))).toBe(true);
    expect(optedOut(headers())).toBe(false);
  });

  it("uses an anonymous id that rotates daily and holds no address", () => {
    const day1 = anonymousId(headers(), new Date("2026-12-14T10:00:00Z"));
    const sameDay = anonymousId(headers(), new Date("2026-12-14T23:00:00Z"));
    const day2 = anonymousId(headers(), new Date("2026-12-15T10:00:00Z"));
    expect(day1).toMatch(/^anon_[a-f0-9]{20}$/);
    expect(day1).toBe(sameDay);
    expect(day1).not.toBe(day2);
    expect(day1).not.toContain("203");
  });

  it("keeps paths only, never query strings", () => {
    expect(cleanPath("/builder?intent=secret+plan#x")).toBe("/builder");
    expect(cleanPath("https://example.com/")).toBeNull();
  });

  it("builds contract-valid events and drops confidential props", () => {
    const ok = toGrowthEvent(body({ path: "/builder?intent=x", props: { servers: 3 } }), headers());
    expect(ok?.path).toBe("/builder");
    expect(ok?.props).toEqual({ servers: 3 });
    expect(toGrowthEvent(body({ props: { intent: "my plan" } }), headers())).toBeNull();
    expect(toGrowthEvent(body({ props: { user_email: "a@b.c" } }), headers())).toBeNull();
  });

  it("accepts only known browser events and strict bodies", () => {
    expect(ClientEventBody.safeParse(body()).success).toBe(true);
    expect(ClientEventBody.safeParse({ ...body(), name: "workspace_returned" }).success).toBe(false);
    expect(ClientEventBody.safeParse({ ...body(), extra: 1 }).success).toBe(false);
    expect(ClientEventBody.safeParse({ ...body(), campaign: { source: "a@b.com" } }).success).toBe(false);
    expect(ClientEventBody.safeParse({ ...body(), referrer: "https://x.com/path" }).success).toBe(false);
  });
});
