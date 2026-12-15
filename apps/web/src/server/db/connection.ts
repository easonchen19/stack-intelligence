import { rootCertificates } from "node:tls";
import type { ConnectionOptions } from "node:tls";
import { SUPABASE_ROOT_CA_2021 } from "./supabase-ca";

/**
 * Where the database is and how to connect to it. Pure functions of the
 * environment, shared by the site, the maintenance job and the catalog CLI.
 *
 * Precedence:
 * 1. SI_DATABASE_URL: an explicit override (the catalog CLI sets it for the
 *    build-time sync).
 * 2. The Supabase integration, connected with the variable prefix
 *    SUPABASE_POSTGRES_: SUPABASE_POSTGRES_POSTGRES_URL (transaction pooler)
 *    and SUPABASE_POSTGRES_POSTGRES_URL_NON_POOLING (session pooler, a real
 *    session for migrations and advisory locks).
 * 3. DATABASE_URL / POSTGRES_URL and DATABASE_URL_UNPOOLED: local Postgres,
 *    CI, and the previous Neon database.
 */

type Env = Record<string, string | undefined>;

export interface DatabaseUrls {
  /** For request-time queries (may be a transaction pooler). */
  pooled?: string;
  /** For migrations, bulk loads and advisory locks (a real session). */
  direct?: string;
  source: "override" | "supabase" | "database_url" | "none";
}

export function resolveDatabaseUrls(env: Env): DatabaseUrls {
  if (env.SI_DATABASE_URL) return { pooled: env.SI_DATABASE_URL, direct: env.SI_DATABASE_URL, source: "override" };
  const supaPooled = env.SUPABASE_POSTGRES_POSTGRES_URL || undefined;
  const supaDirect = env.SUPABASE_POSTGRES_POSTGRES_URL_NON_POOLING || undefined;
  if (supaPooled || supaDirect) {
    return { pooled: supaPooled ?? supaDirect, direct: supaDirect ?? supaPooled, source: "supabase" };
  }
  const pooled = env.DATABASE_URL || env.POSTGRES_URL || undefined;
  const direct = env.DATABASE_URL_UNPOOLED || pooled;
  return pooled || direct ? { pooled: pooled ?? direct, direct, source: "database_url" } : { source: "none" };
}

/** The pre-Supabase database (Neon), when it is still connected. */
export function previousDatabaseUrl(env: Env): string | undefined {
  return env.DATABASE_URL_UNPOOLED || env.DATABASE_URL || env.POSTGRES_URL || undefined;
}

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

export function isSupabaseUrl(url: string): boolean {
  const host = hostOf(url);
  return Boolean(host && (host.endsWith(".supabase.com") || host.endsWith(".supabase.co")));
}

/** Supabase's transaction pooler (port 6543), or any URL marked pgbouncer=true. */
export function isTransactionPooler(url: string): boolean {
  try {
    const u = new URL(url);
    return u.searchParams.get("pgbouncer") === "true" || (isSupabaseUrl(url) && u.port === "6543");
  } catch {
    return false;
  }
}

/**
 * pg currently treats sslmode=require/prefer/verify-ca as verify-full (full
 * certificate and hostname checks) and warns on every cold start that pg v9
 * will weaken them to libpq semantics. Pin verify-full explicitly: the same
 * security today, no weakening on upgrade, and no warning in the error logs.
 */
export function withVerifiedTls(url: string): string {
  try {
    const parsed = new URL(url);
    const mode = parsed.searchParams.get("sslmode");
    if (mode !== "require" && mode !== "prefer" && mode !== "verify-ca") return url;
    parsed.searchParams.set("sslmode", "verify-full");
    return parsed.toString();
  } catch {
    return url;
  }
}

export interface PgConnection {
  connectionString: string;
  ssl?: ConnectionOptions;
  /** False when the server is a pooler that may refuse startup settings. */
  serverSettingsAllowed: boolean;
}

/**
 * Connection settings for one URL. Supabase certificates are issued by
 * Supabase's own root CA, which Node doesn't trust by default, so it is added
 * (next to the public roots) and certificates and host names are fully
 * verified. TLS parameters are removed from the URL because pg lets them
 * override the explicit `ssl` option.
 */
export function pgConnection(url: string): PgConnection {
  if (!isSupabaseUrl(url)) {
    return { connectionString: withVerifiedTls(url), serverSettingsAllowed: !isTransactionPooler(url) };
  }
  const parsed = new URL(url);
  for (const key of ["sslmode", "ssl", "sslrootcert", "sslcert", "sslkey", "uselibpqcompat"]) {
    parsed.searchParams.delete(key);
  }
  return {
    connectionString: parsed.toString(),
    ssl: { ca: [...rootCertificates, SUPABASE_ROOT_CA_2021], rejectUnauthorized: true },
    // Supabase's pooler (Supavisor) may not accept pg's statement_timeout
    // startup parameter; time limits are applied on the client instead.
    serverSettingsAllowed: false,
  };
}

export function isLocalDatabaseUrl(url: string): boolean {
  const host = hostOf(url);
  return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
}
