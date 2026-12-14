import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { StackManifest } from "@stack-intel/contracts";
import { buildManifest } from "@/builder/manifest";
import { builderQuery, STACK_ID_RE, type BuilderState } from "@/builder/state";
import { query, withTransaction } from "@/server/db/client";
import { recommend } from "./recommend";

/**
 * Saved stacks. The manifest is always recomputed on the server from the
 * builder state and the catalog, so a client can't save servers or tools that
 * don't exist. Anyone with the link can read a stack; only the holder of the
 * edit token can change it.
 */
const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function newStackId(): string {
  const bytes = randomBytes(12);
  return `stk_${[...bytes].map((b) => ID_ALPHABET[b % ID_ALPHABET.length]).join("")}`;
}

export { STACK_ID_RE };
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
/** The builder query stored with a stack never names a stack: the edit link adds it only for its editor. */
const storedQuery = (state: BuilderState) => builderQuery({ ...state, stack: null });

export function tokenMatches(token: string, hash: string): boolean {
  const a = Buffer.from(hashToken(token), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface SavedStack {
  manifest: StackManifest;
  builderQuery: string;
  createdAt: string;
  updatedAt: string;
}

export type SaveResult =
  | { ok: true; id: string; revision: number; editToken?: string; manifest: StackManifest }
  | { ok: false; status: 400 | 403 | 404; error: string };

export async function createStack(state: BuilderState, name?: string): Promise<SaveResult> {
  const rec = await recommend(state);
  const now = new Date().toISOString();
  const id = newStackId();
  const manifest = buildManifest(rec, { id, revision: 1, name, createdAt: now, updatedAt: now });
  if (!manifest) return { ok: false, status: 400, error: "The stack has no servers to save" };
  const editToken = randomBytes(24).toString("base64url");
  await withTransaction(async (client) => {
    await client.query(
      `insert into stacks (id, revision, name, manifest, builder_query, edit_token_hash, created_at, updated_at)
       values ($1, 1, $2, $3, $4, $5, $6, $6)`,
      [id, manifest.name, JSON.stringify(manifest), storedQuery(state), hashToken(editToken), now],
    );
    await client.query(
      "insert into stack_revisions (stack_id, revision, manifest, created_at) values ($1, 1, $2, $3)",
      [id, JSON.stringify(manifest), now],
    );
  });
  return { ok: true, id, revision: 1, editToken, manifest };
}

export async function updateStack(id: string, token: string, state: BuilderState, name?: string): Promise<SaveResult> {
  if (!STACK_ID_RE.test(id)) return { ok: false, status: 404, error: "Stack not found" };
  const rec = await recommend(state);
  return withTransaction(async (client) => {
    const found = await client.query<{ revision: number; edit_token_hash: string; created_at: Date; name: string }>(
      "select revision, edit_token_hash, created_at, name from stacks where id = $1 for update",
      [id],
    );
    const row = found.rows[0];
    if (!row) return { ok: false, status: 404, error: "Stack not found" } as const;
    if (!tokenMatches(token, row.edit_token_hash)) {
      return { ok: false, status: 403, error: "This edit token can't change this stack" } as const;
    }
    const revision = row.revision + 1;
    const now = new Date().toISOString();
    const manifest = buildManifest(rec, {
      id,
      revision,
      name: name ?? row.name,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: now,
    });
    if (!manifest) return { ok: false, status: 400, error: "The stack has no servers to save" } as const;
    await client.query(
      "update stacks set revision = $2, name = $3, manifest = $4, builder_query = $5, updated_at = $6 where id = $1",
      [id, revision, manifest.name, JSON.stringify(manifest), storedQuery(state), now],
    );
    await client.query(
      "insert into stack_revisions (stack_id, revision, manifest, created_at) values ($1, $2, $3, $4)",
      [id, revision, JSON.stringify(manifest), now],
    );
    return { ok: true, id, revision, manifest } as const;
  });
}

export async function getStack(id: string): Promise<SavedStack | null> {
  if (!STACK_ID_RE.test(id)) return null;
  const rows = await query<{ manifest: unknown; builder_query: string; created_at: Date; updated_at: Date }>(
    "select manifest, builder_query, created_at, updated_at from stacks where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const manifest = StackManifest.safeParse(row.manifest);
  if (!manifest.success) return null;
  return {
    manifest: manifest.data,
    builderQuery: row.builder_query,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function listStacksByIds(
  ids: readonly string[],
): Promise<{ id: string; name: string; revision: number; servers: number; updatedAt: string }[]> {
  const valid = ids.filter((id) => STACK_ID_RE.test(id));
  if (valid.length === 0) return [];
  const rows = await query<{ id: string; name: string; revision: number; servers: number; updated_at: Date }>(
    `select id, name, revision, jsonb_array_length(manifest -> 'servers') as servers, updated_at
     from stacks where id = any($1::text[]) order by updated_at desc`,
    [valid],
  );
  return rows.map((r) => ({ ...r, updatedAt: new Date(r.updated_at).toISOString() }));
}

/** Cookie that lets the browser that saved a stack edit it. httpOnly; never readable by scripts. */
export const editCookieName = (id: string) => `si_edit_${id}`;

/** Current catalog titles for a stack's servers (a saved manifest stores ids only). */
export async function serverTitles(names: readonly string[]): Promise<Map<string, string>> {
  if (names.length === 0) return new Map();
  const rows = await query<{ name: string; title: string | null }>(
    "select name, title from servers where name = any($1::text[])",
    [names],
  );
  return new Map(rows.filter((r) => r.title).map((r) => [r.name, r.title!]));
}
