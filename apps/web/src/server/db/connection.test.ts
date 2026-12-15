import { X509Certificate } from "node:crypto";
import { rootCertificates } from "node:tls";
import { describe, expect, it } from "vitest";
import { isTransactionPooler, pgConnection, previousDatabaseUrl, resolveDatabaseUrls } from "./connection";
import { SUPABASE_ROOT_CA_2021 } from "./supabase-ca";

const SUPA_POOLED =
  "postgres://postgres.ref:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x";
const SUPA_SESSION = "postgres://postgres.ref:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require";
const NEON = "postgresql://u:p@ep-x-pooler.us-east-1.aws.neon.tech/db?sslmode=require&channel_binding=require";
const NEON_DIRECT = "postgresql://u:p@ep-x.us-east-1.aws.neon.tech/db?sslmode=require";

describe("resolveDatabaseUrls", () => {
  it("prefers Supabase over the previous database when both are connected", () => {
    expect(
      resolveDatabaseUrls({
        DATABASE_URL: NEON,
        DATABASE_URL_UNPOOLED: NEON_DIRECT,
        SUPABASE_POSTGRES_POSTGRES_URL: SUPA_POOLED,
        SUPABASE_POSTGRES_POSTGRES_URL_NON_POOLING: SUPA_SESSION,
      }),
    ).toEqual({ pooled: SUPA_POOLED, direct: SUPA_SESSION, source: "supabase" });
  });

  it("lets an explicit override win (the build-time sync)", () => {
    expect(
      resolveDatabaseUrls({ SI_DATABASE_URL: "postgres://x/db", SUPABASE_POSTGRES_POSTGRES_URL: SUPA_POOLED }),
    ).toEqual({ pooled: "postgres://x/db", direct: "postgres://x/db", source: "override" });
  });

  it("falls back to DATABASE_URL for local, CI and Neon", () => {
    expect(resolveDatabaseUrls({ DATABASE_URL: NEON, DATABASE_URL_UNPOOLED: NEON_DIRECT })).toEqual({
      pooled: NEON,
      direct: NEON_DIRECT,
      source: "database_url",
    });
    expect(resolveDatabaseUrls({ POSTGRES_URL: "postgres://p/db" })).toEqual({
      pooled: "postgres://p/db",
      direct: "postgres://p/db",
      source: "database_url",
    });
    expect(resolveDatabaseUrls({})).toEqual({ source: "none" });
  });

  it("uses whichever Supabase URL exists for both roles", () => {
    expect(resolveDatabaseUrls({ SUPABASE_POSTGRES_POSTGRES_URL: SUPA_POOLED })).toMatchObject({
      pooled: SUPA_POOLED,
      direct: SUPA_POOLED,
    });
  });

  it("names the previous database only from the non-Supabase variables", () => {
    expect(previousDatabaseUrl({ DATABASE_URL: NEON, DATABASE_URL_UNPOOLED: NEON_DIRECT })).toBe(NEON_DIRECT);
    expect(previousDatabaseUrl({ SUPABASE_POSTGRES_POSTGRES_URL: SUPA_POOLED })).toBeUndefined();
  });
});

describe("pgConnection", () => {
  it("verifies Supabase certificates against Supabase's root CA plus the public roots", () => {
    const conn = pgConnection(SUPA_POOLED);
    expect(conn.ssl?.rejectUnauthorized).toBe(true);
    expect(conn.ssl?.ca).toEqual([...rootCertificates, SUPABASE_ROOT_CA_2021]);
    const url = new URL(conn.connectionString);
    // pg would let sslmode in the URL override the explicit ssl option.
    expect(url.searchParams.has("sslmode")).toBe(false);
    expect(url.searchParams.get("supa")).toBe("base-pooler.x");
    expect(url.username).toBe("postgres.ref");
    expect(url.port).toBe("6543");
    expect(conn.serverSettingsAllowed).toBe(false);
  });

  it("keeps the verify-full pin for other hosts", () => {
    const conn = pgConnection(NEON);
    expect(new URL(conn.connectionString).searchParams.get("sslmode")).toBe("verify-full");
    expect(conn.ssl).toBeUndefined();
    expect(conn.serverSettingsAllowed).toBe(true);
    expect(pgConnection("postgres://postgres@127.0.0.1:54329/stack_intel")).toEqual({
      connectionString: "postgres://postgres@127.0.0.1:54329/stack_intel",
      serverSettingsAllowed: true,
    });
  });

  it("recognises transaction poolers", () => {
    expect(isTransactionPooler(SUPA_POOLED)).toBe(true);
    expect(isTransactionPooler(SUPA_SESSION)).toBe(false);
    expect(isTransactionPooler("postgres://h:6543/db?pgbouncer=true")).toBe(true);
    expect(isTransactionPooler(NEON)).toBe(false);
  });

  it("ships the genuine Supabase Root 2021 CA", () => {
    const cert = new X509Certificate(SUPABASE_ROOT_CA_2021);
    expect(cert.subject).toContain("CN=Supabase Root 2021 CA");
    expect(cert.ca).toBe(true);
    expect(cert.fingerprint256).toBe(
      "80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA",
    );
    expect(new Date(cert.validTo).getUTCFullYear()).toBe(2031);
  });
});
