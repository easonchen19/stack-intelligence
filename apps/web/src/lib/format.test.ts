import { describe, expect, it } from "vitest";
import { formatDate, formatInt, percent } from "./format";

describe("format", () => {
  it("formats integers, percentages and UTC dates deterministically", () => {
    expect(formatInt(89500)).toBe("89,500");
    expect(percent(63394, 89500)).toBe(71);
    expect(percent(1, 0)).toBe(0);
    expect(formatDate("2026-12-13T03:41:10.629Z")).toBe("13 Dec 2026");
  });
});
