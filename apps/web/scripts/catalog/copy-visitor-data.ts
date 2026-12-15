import { Client } from "pg";
import { withTransaction } from "../../src/server/db/client";
import { pgConnection } from "../../src/server/db/connection";

/**
 * One-time copy of visitor data from the previous database (Neon) into the
 * current one (Supabase), run by the first production build that targets
 * Supabase. The catalog itself is not copied: the same build loads it fresh
 * from the Official MCP Registry.
 *
 * - The source is only read, in a read-only session.
 * - Everything is written in one transaction on the target, together with a
 *   marker in `data_migrations`, so the copy happens once and never half-way.
 *   Later builds see the marker and skip, so rows deleted on request after
 *   the move are never brought back.
 * - Rows keep their ids and timestamps; identity sequences continue after the
 *   highest copied id. Existing rows on the target win (on conflict do nothing).
 * - Rate-limit counters are not copied: they expire within a day.
 */

export const COPY_MARKER = "visitor_data_from_neon";

/** Parents before children (stack_revisions references stacks). */
export const VISITOR_TABLES = [
  { table: "signups", orderBy: "id", identity: true },
  { table: "publisher_inquiries", orderBy: "id", identity: true },
  { table: "growth_events", orderBy: "id", identity: true },
  { table: "stacks", orderBy: "id", identity: false },
  { table: "stack_revisions", orderBy: "stack_id, revision", identity: false },
] as const;

const BATCH = 1000;

export type CopyResult = { status: "skipped"; reason: string } | { status: "copied"; rows: Record<string, number> };

export async function copyVisitorData(sourceUrl: string): Promise<CopyResult> {
  const done = await withTransaction(async (c) => {
    const { rows } = await c.query("select 1 from data_migrations where name = $1", [COPY_MARKER]);
    return rows.length > 0;
  });
  if (done) return { status: "skipped", reason: "already copied" };

  const { connectionString, ssl } = pgConnection(sourceUrl);
  const source = new Client({ connectionString, ssl, connectionTimeoutMillis: 15_000 });
  await source.connect();
  try {
    await source.query("set session characteristics as transaction read only");
    return await withTransaction(async (target) => {
      // Lock the marker row's slot: a concurrent build waits, then sees it.
      await target.query("lock table data_migrations in exclusive mode");
      const again = await target.query("select 1 from data_migrations where name = $1", [COPY_MARKER]);
      if (again.rows.length) return { status: "skipped", reason: "already copied" } as const;

      const counts: Record<string, number> = {};
      for (const { table, orderBy, identity } of VISITOR_TABLES) {
        let copied = 0;
        for (let offset = 0; ; offset += BATCH) {
          const batch = await source.query<{ r: unknown }>(
            `select to_jsonb(t) as r from ${table} t order by ${orderBy} limit ${BATCH} offset $1`,
            [offset],
          );
          if (!batch.rows.length) break;
          const inserted = await target.query(
            `insert into ${table} ${identity ? "overriding system value" : ""}
             select * from jsonb_populate_recordset(null::${table}, $1::jsonb)
             on conflict do nothing`,
            [JSON.stringify(batch.rows.map((row) => row.r))],
          );
          copied += inserted.rowCount ?? 0;
          if (batch.rows.length < BATCH) break;
        }
        if (identity) {
          await target.query(
            `select setval(pg_get_serial_sequence('${table}', 'id'), coalesce(max(id), 1), max(id) is not null) from ${table}`,
          );
        }
        counts[table] = copied;
      }
      await target.query("insert into data_migrations (name, detail) values ($1, $2)", [
        COPY_MARKER,
        JSON.stringify({ rows: counts }),
      ]);
      return { status: "copied", rows: counts } as const;
    });
  } finally {
    await source.end().catch(() => undefined);
  }
}
