import { describe, expect, it } from "vitest";
import { cronAuthorized, refreshCatalog, RETENTION } from "./maintenance";

describe("cron authorization", () => {
  const secret = "0123456789abcdef0123";
  it("accepts only the exact bearer secret", () => {
    expect(cronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(cronAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
    expect(cronAuthorized(secret, secret)).toBe(false);
    expect(cronAuthorized(null, secret)).toBe(false);
  });

  it("fails closed without a usable secret", () => {
    expect(cronAuthorized("Bearer ", undefined)).toBe(false);
    expect(cronAuthorized("Bearer ", "")).toBe(false);
    expect(cronAuthorized("Bearer short", "short")).toBe(false);
  });

  it("keeps the retention the privacy notice promises", () => {
    expect(RETENTION.growthEventsDays).toBe(395);
    expect(RETENTION.publisherInquiryMonths).toBe(24);
  });

  it("reports a failed catalog refresh when the database can't be reached", async () => {
    const result = await refreshCatalog({ DATABASE_URL_UNPOOLED: "postgres://u:p@127.0.0.1:1/db" });
    expect(result.status).toBe("failed");
  });
});
