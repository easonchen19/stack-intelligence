import { describe, expect, it } from "vitest";
import { summary } from "./tool-row";

describe("tool row summary", () => {
  it("keeps the first paragraph and collapses whitespace", () => {
    expect(summary("Search the web.\n\n  Best for: news.\nReturns: text")).toBe("Search the web.");
    expect(summary("  Line one\n  line two  ")).toBe("Line one line two");
    expect(summary("")).toBe("");
  });
});
