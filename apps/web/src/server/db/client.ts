import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { isLocalDatabaseUrl, pgConnection, resolveDatabaseUrls, withVerifiedTls } from "./connection";

export { isLocalDatabaseUrl, withVerifiedTls };

/**
 * PostgreSQL access for server code and ingestion scripts.
 *
 * - The connection string is resolved by `resolveDatabaseUrls` (connection.ts):
 *   the Supabase integration first, then DATABASE_URL / POSTGRES_URL. Nothing
 *   is read at module scope.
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

/** The request-time connection string, unmodified (TLS options are applied in getPool). */
export function databaseUrl(): string | undefined {
  return resolveDatabaseUrls(process.env).pooled;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(databaseUrl());
}

export function getPool(): Pool {
  const url = databaseUrl();
  if (!url) throw new DatabaseNotConfiguredError();
  if (pool && poolUrl === url) return pool;
  const conn = pgConnection(url);
  // Bound every statement; public pages must never hang on the database. On a
  // server that accepts it, the limit is enforced by Postgres itself; behind
  // Supabase's pooler the client gives up instead (and discards the client).
  const timeout = Number(process.env.DATABASE_STATEMENT_TIMEOUT_MS ?? 10_000);
  pool = new Pool({
    connectionString: conn.connectionString,
    ssl: conn.ssl,
    // Small on purpose: every server instance gets its own pool, and a burst
    // of requests can start many instances against one small database.
    max: Number(process.env.DATABASE_POOL_MAX ?? 3),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
    ...(conn.serverSettingsAllowed ? { statement_timeout: timeout } : { query_timeout: timeout }),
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
  let value: T;
  try {
    await client.query("begin");
    value = await fn(client);
    await client.query("commit");
  } catch (err) {
    await client.query("rollback").catch(() => undefined);
    // A failed or timed-out client may be mid-query: discard it, don't reuse it.
    client.release(err instanceof Error ? err : true);
    throw err;
  }
  client.release();
  return value;
}

export async function closePool(): Promise<void> {
  const current = pool;
  pool = undefined;
  poolUrl = undefined;
  await current?.end();
}
