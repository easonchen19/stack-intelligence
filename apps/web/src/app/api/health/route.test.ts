import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ configured: true, query: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/server/db/client", () => ({
  isDatabaseConfigured: () => db.configured,
  query: db.query,
}));

import { GET } from "./route";

describe("GET /api/health", () => {
  beforeEach(() => {
    db.configured = true;
    db.query.mockReset();
  });

  it("is ok with the last catalog sync time", async () => {
    db.query.mockResolvedValue([{ at: new Date("2026-12-15T16:37:20Z") }]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      status: "ok",
      database: "ok",
      catalogSyncedAt: "2026-12-15T16:37:20.000Z",
    });
  });

  it("tells a reachable but unmigrated database apart from an outage", async () => {
    db.query.mockRejectedValue(Object.assign(new Error('relation "ingestion_runs" does not exist'), { code: "42P01" }));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ status: "degraded", database: "ok", schema: "missing" });
  });

  it("reports other failures as unavailable without detail", async () => {
    db.query.mockRejectedValue(new Error("self-signed certificate in certificate chain"));
    const res = await GET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toMatchObject({ status: "unavailable", database: "unavailable" });
    expect(JSON.stringify(body)).not.toContain("certificate");
  });
});
