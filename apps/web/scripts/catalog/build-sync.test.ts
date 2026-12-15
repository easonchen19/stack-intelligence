import { describe, expect, it } from "vitest";
import { buildSyncGate } from "./build-sync";

const db = { DATABASE_URL: "postgres://pooled.example/db", DATABASE_URL_UNPOOLED: "postgres://direct.example/db" };

describe("buildSyncGate", () => {
  it("skips local, CI and preview builds even when the flag and a database are present", () => {
    expect(buildSyncGate({ ...db, SI_CATALOG_ON_BUILD: "1" })).toMatchObject({ run: false });
    expect(buildSyncGate({ ...db, SI_CATALOG_ON_BUILD: "1", VERCEL_ENV: "preview" })).toMatchObject({ run: false });
    expect(buildSyncGate({ ...db, SI_CATALOG_ON_BUILD: "1", VERCEL_ENV: "development" })).toMatchObject({
      run: false,
    });
  });

  it("skips production builds unless the flag is exactly 1", () => {
    expect(buildSyncGate({ ...db, VERCEL_ENV: "production" })).toMatchObject({ run: false });
    expect(buildSyncGate({ ...db, VERCEL_ENV: "production", SI_CATALOG_ON_BUILD: "true" })).toMatchObject({
      run: false,
    });
  });

  it("runs on production with the flag, preferring the direct connection", () => {
    expect(buildSyncGate({ ...db, VERCEL_ENV: "production", SI_CATALOG_ON_BUILD: "1" })).toEqual({
      run: true,
      databaseUrl: db.DATABASE_URL_UNPOOLED,
    });
    expect(
      buildSyncGate({ VERCEL_ENV: "production", SI_CATALOG_ON_BUILD: "1", POSTGRES_URL: "postgres://p.example/db" }),
    ).toEqual({ run: true, databaseUrl: "postgres://p.example/db" });
  });

  it("fails the build when the flag is on but no database is configured", () => {
    expect(() => buildSyncGate({ VERCEL_ENV: "production", SI_CATALOG_ON_BUILD: "1" })).toThrow(/no database URL/);
  });
});

describe("buildSyncGate with Supabase connected", () => {
  const supa = {
    SUPABASE_POSTGRES_POSTGRES_URL: "postgres://u.ref:p@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
    SUPABASE_POSTGRES_POSTGRES_URL_NON_POOLING: "postgres://u.ref:p@aws-0-us-east-1.pooler.supabase.com:5432/postgres",
  };
  const prod = { VERCEL_ENV: "production", SI_CATALOG_ON_BUILD: "1" };

  it("targets Supabase's session connection and names Neon as the copy source", () => {
    expect(buildSyncGate({ ...prod, ...db, ...supa })).toEqual({
      run: true,
      databaseUrl: supa.SUPABASE_POSTGRES_POSTGRES_URL_NON_POOLING,
      copyFrom: db.DATABASE_URL_UNPOOLED,
    });
  });

  it("has nothing to copy once the previous database is disconnected", () => {
    expect(buildSyncGate({ ...prod, ...supa })).toEqual({
      run: true,
      databaseUrl: supa.SUPABASE_POSTGRES_POSTGRES_URL_NON_POOLING,
    });
  });

  it("never copies when Supabase isn't the target", () => {
    expect(buildSyncGate({ ...prod, ...db })).not.toHaveProperty("copyFrom");
  });
});
