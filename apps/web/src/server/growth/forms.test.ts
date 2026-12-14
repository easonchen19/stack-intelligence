import { describe, expect, it } from "vitest";
import { isHoneypotFilled, parsePublisherInquiry, parseSignup, sourcePath } from "./forms";
import { submittedValues } from "./form-state";

const form = (entries: [string, string][]) => {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
};

describe("signup parsing", () => {
  it("accepts a valid signup and normalises the address", () => {
    const r = parseSignup(
      form([
        ["email", "  Person@Example.COM "],
        ["role", "ai_engineer"],
        ["interests", "gateway_beta"],
        ["interests", "gateway_beta"],
        ["interests", "benchmarks"],
      ]),
    );
    expect(r).toEqual({
      ok: true,
      value: { email: "person@example.com", role: "ai_engineer", interests: ["gateway_beta", "benchmarks"] },
    });
  });

  it("maps errors to fields", () => {
    const r = parseSignup(
      form([
        ["email", "not-an-email"],
        ["role", "admin"],
        ["interests", "benchmarks"],
      ]),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors).sort()).toEqual(["email", "role"]);
  });

  it("requires at least one interest and rejects unknown ones", () => {
    const none = parseSignup(form([["email", "a@example.com"]]));
    expect(none.ok || none.fieldErrors.interests).toBeTruthy();
    expect(none.ok).toBe(false);
    expect(
      parseSignup(
        form([
          ["email", "a@example.com"],
          ["interests", "spam"],
        ]),
      ).ok,
    ).toBe(false);
  });
});

describe("publisher inquiry parsing", () => {
  const valid: [string, string][] = [
    ["company", "Example Co"],
    ["email", "dev@example.com"],
    ["serverUrl", "https://example.com/mcp"],
    ["capabilities", "web-search"],
    ["objective", "independent_evaluation"],
  ];

  it("accepts a valid inquiry", () => {
    expect(parsePublisherInquiry(form(valid)).ok).toBe(true);
  });

  it("requires an https URL and known capabilities", () => {
    const http = valid.map(([k, v]) => [k, k === "serverUrl" ? "http://example.com" : v] as [string, string]);
    const r = parsePublisherInquiry(form(http));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.serverUrl).toBeTruthy();
    const unknown = valid.map(([k, v]) => [k, k === "capabilities" ? "not-a-capability" : v] as [string, string]);
    expect(parsePublisherInquiry(form(unknown)).ok).toBe(false);
  });

  it("rejects overlong URLs", () => {
    const long = valid.map(
      ([k, v]) => [k, k === "serverUrl" ? `https://example.com/${"a".repeat(600)}` : v] as [string, string],
    );
    expect(parsePublisherInquiry(form(long)).ok).toBe(false);
  });
});

describe("spam guard and helpers", () => {
  it("detects the hidden field bots fill in", () => {
    expect(isHoneypotFilled(form([["website", "http://spam"]]))).toBe(true);
    expect(isHoneypotFilled(form([["website", ""]]))).toBe(false);
  });

  it("accepts only plain source paths", () => {
    expect(sourcePath(form([["path", "/research/report"]]))).toBe("/research/report");
    expect(sourcePath(form([["path", "https://evil.example"]]))).toBeNull();
    expect(sourcePath(form([["path", "/x?email=a@b.c"]]))).toBeNull();
  });

  it("returns submitted values so the form keeps them", () => {
    const v = submittedValues(
      form([
        ["email", "a@b.c"],
        ["capabilities", "web-search"],
      ]),
      ["email", "capabilities"],
    );
    expect(v).toEqual({ email: "a@b.c", capabilities: ["web-search"] });
  });
});
