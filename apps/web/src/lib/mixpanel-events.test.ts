import { EarlyAccessSignup } from "@stack-intel/contracts";
import { describe, expect, it } from "vitest";
import {
  acquisitionSource,
  earlyAccessProps,
  landingProps,
  replayAllowed,
  SIGNUP_ROLES,
  utcTimestamp,
} from "./mixpanel-events";

describe("landing_viewed properties", () => {
  it("prefers the campaign tag, then a known referring site, then referral or direct", () => {
    expect(acquisitionSource("LinkedIn", "news.ycombinator.com")).toBe("linkedin");
    expect(acquisitionSource(undefined, "www.linkedin.com")).toBe("linkedin");
    expect(acquisitionSource(undefined, "lnkd.in")).toBe("linkedin");
    expect(acquisitionSource(undefined, "t.co")).toBe("x");
    expect(acquisitionSource(undefined, "www.google.co.uk")).toBe("google");
    expect(acquisitionSource(undefined, "news.ycombinator.com")).toBe("hacker_news");
    expect(acquisitionSource(undefined, "blog.example.org")).toBe("referral");
    expect(acquisitionSource(undefined, undefined)).toBe("direct");
    expect(acquisitionSource("  ", undefined)).toBe("direct");
  });

  it("omits campaign when the link had none", () => {
    expect(landingProps({ returning: false })).toEqual({ source: "direct", visitor_type: "new" });
    expect(landingProps({ utmSource: "x", utmCampaign: "launch-week", returning: true })).toEqual({
      source: "x",
      campaign: "launch-week",
      visitor_type: "returning",
    });
  });
});

describe("early_access_requested properties", () => {
  it("sends the email's domain, never the address, and the role as chosen", () => {
    const props = earlyAccessProps(" Ada.Lovelace@Example.COM ", "ai_engineer");
    expect(props).toEqual({ email_domain: "example.com", role: "ai_engineer" });
    expect(JSON.stringify(props)).not.toContain("ada");
  });

  it("omits what it can't vouch for (no company size: the form doesn't ask)", () => {
    expect(earlyAccessProps("not-an-email", "")).toEqual({});
    expect(earlyAccessProps("a@localhost", "ceo")).toEqual({});
    expect(earlyAccessProps("a@b.co", "")).toEqual({ email_domain: "b.co" });
  });

  it("knows exactly the roles the signup contract accepts", () => {
    expect([...SIGNUP_ROLES]).toEqual(EarlyAccessSignup.shape.role.unwrap().options);
  });
});

describe("session replay", () => {
  it("never records where the address can carry what a visitor typed", () => {
    expect(replayAllowed("/", "")).toBe(true);
    expect(replayAllowed("/", "?utm_source=linkedin&utm_campaign=launch")).toBe(true);
    expect(replayAllowed("/research/state-of-the-mcp-registry", "")).toBe(true);
    expect(replayAllowed("/builder", "")).toBe(false);
    expect(replayAllowed("/builder", "?intent=secret")).toBe(false);
    expect(replayAllowed("/stacks", "")).toBe(false);
    expect(replayAllowed("/stacks/stk_abcdefgh12", "")).toBe(false);
    expect(replayAllowed("/explore", "?q=github")).toBe(false);
    expect(replayAllowed("/builderish", "")).toBe(true);
  });
});

it("formats timestamps as Mixpanel UTC datetimes", () => {
  expect(utcTimestamp(new Date("2026-12-15T17:04:05.678Z"))).toBe("2026-12-15T17:04:05");
});
