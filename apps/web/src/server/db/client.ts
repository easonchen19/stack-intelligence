import { Pool, type PoolClient, type QueryResultRow } from "pg";

/**
 * PostgreSQL access for server code and ingestion scripts.
 *
 * - The connection string comes from DATABASE_URL (or POSTGRES_URL, which the
 *   Vercel Neon integration also sets). Nothing is read at module scope.
 * - Queries are always parameterized; never interpolate input into SQL text.
 * - On Vercel, the pool is attached to the function lifecycle so idle
 *   connections are released before the instance suspends.
 */

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not set");
    this.name = "DatabaseNotConfiguredError";
  }
}

let pool: Pool | undefined;
let poolUrl: string | undefined;

export function databaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
  return url && withVerifiedTls(url);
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

export function isDatabaseConfigured(): boolean {
  return Boolean(databaseUrl());
}

/** True for loopback hosts. Used to keep fixture data away from shared databases. */
export function isLocalDatabaseUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

export function getPool(): Pool {
  const url = databaseUrl();
  if (!url) throw new DatabaseNotConfiguredError();
  if (pool && poolUrl === url) return pool;
  pool = new Pool({
    connectionString: url,
    // Small on purpose: every server instance gets its own pool, and a burst
    // of requests can start many instances against one small database.
    max: Number(process.env.DATABASE_POOL_MAX ?? 3),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
    // Bound every statement; public pages must never hang on the database.
    statement_timeout: Number(process.env.DATABASE_STATEMENT_TIMEOUT_MS ?? 10_000),
    application_name: "optivio-web",
  });
  poolUrl = url;
  if (process.env.VERCEL) {
    void import("@vercel/functions").then(({ attachDatabasePool }) => attachDatabasePool(pool!)).catch(() => undefined);
  }
  return pool;
}

export async function query<T extends QueryResultRow>(text: string, params: readonly unknown[] = []): Promise<T[]> {
  const result = await getPool().query<T>(text, params as unknown[]);
  return result.rows;
}

/** Run `fn` in a transaction. Rolls back on any error. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const value = await fn(client);
    await client.query("commit");
    return value;
  } catch (err) {
    await client.query("rollback").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  const current = pool;
  pool = undefined;
  poolUrl = undefined;
  await current?.end();
}
