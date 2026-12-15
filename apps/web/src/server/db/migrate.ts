import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { withTransaction, query } from "./client";

/**
 * Minimal forward-only migration runner for db/migrations/*.sql.
 *
 * Each file runs once, in name order, inside a transaction. Applied files are
 * recorded with a checksum; editing an applied migration is an error (write a
 * new migration instead).
 */

export interface MigrationResult {
  applied: string[];
  alreadyApplied: string[];
}

/** Finds db/migrations by walking up from `start` to the workspace root. */
export function findMigrationsDir(start = process.cwd()): string {
  let dir = path.resolve(start);
  for (;;) {
    const candidate = path.join(dir, "db", "migrations");
    if (existsSync(path.join(dir, "pnpm-workspace.yaml")) && existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error(`db/migrations not found above ${start}`);
    dir = parent;
  }
}

const checksum = (sql: string) => `sha256:${createHash("sha256").update(sql).digest("hex")}`;

export async function migrate(dir = findMigrationsDir()): Promise<MigrationResult> {
  await query(`create table if not exists schema_migrations (
    version text primary key,
    checksum text not null,
    applied_at timestamptz not null default now()
  )`);
  const files = readdirSync(dir)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
    .sort();
  const rows = await query<{ version: string; checksum: string }>("select version, checksum from schema_migrations");
  const done = new Map(rows.map((r) => [r.version, r.checksum]));
  const result: MigrationResult = { applied: [], alreadyApplied: [] };

  for (const file of files) {
    const sql = readFileSync(path.join(dir, file), "utf8");
    const sum = checksum(sql);
    const prior = done.get(file);
    if (prior) {
      if (prior !== sum) throw new Error(`Migration ${file} changed after it was applied; add a new migration instead`);
      result.alreadyApplied.push(file);
      continue;
    }
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query("insert into schema_migrations (version, checksum) values ($1, $2)", [file, sum]);
    });
    result.applied.push(file);
  }
  await restrictDataApi();
  return result;
}

/**
 * Supabase publishes the `public` schema through its Data API to anyone who
 * has the project's publishable (anon) key, and grants its `anon` and
 * `authenticated` roles access to new tables by default. The site never uses
 * that API: it connects as the tables' owner, which row-level security does
 * not restrict. So every table gets RLS with no policies, and those two roles
 * lose their grants. Runs after every migrate, so later tables are covered
 * too. Elsewhere (local, CI, Neon) only the RLS step applies, and owners and
 * superusers bypass it.
 */
export async function restrictDataApi(): Promise<void> {
  await query(`do $$
declare
  t record;
  r text;
begin
  for t in
    select format('%I.%I', n.nspname, c.relname) as name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
  loop
    begin
      execute 'alter table ' || t.name || ' enable row level security';
    exception when insufficient_privilege then
      raise notice 'not the owner of %, skipped', t.name;
    end;
  end loop;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
    end if;
  end loop;
end $$`);
}
