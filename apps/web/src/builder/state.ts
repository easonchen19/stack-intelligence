import { getCapability } from "@/catalog/taxonomy";
import { EXAMPLE_TASKS } from "@/content/home";
import { parseAdd } from "@/catalog/explore-params";
import { REGISTRY_NAME_RE } from "@/catalog/registry";
import { PRIORITIES, type Priority } from "./types";

/**
 * Builder state lives entirely in the URL, so it survives refresh, back/forward
 * and sharing, and every control is a plain link or GET form (no client-side
 * state). Parsing validates and bounds everything; invalid values are dropped,
 * never echoed.
 *
 *   intent   objective text (≤ 500 chars)       example  homepage example id
 *   priority quality|simplicity|cost|speed      local=1  allow local-only servers
 *   need     capability to add (repeatable)     drop     capability to remove
 *   use      server to keep (repeatable)        skip     server to exclude
 *   tools    "server~tool,tool" explicit tool choice ("server~" = none)
 *   add      "server/tool" from a tool page (pins the server, selects the tool)
 *   cap      capability chosen in the "add a capability" form (overrides an earlier drop)
 *   stack    the saved stack being edited (kept across every builder link, so a save
 *            becomes a new revision; editing still requires this browser's edit token)
 */
export interface BuilderState {
  intent: string;
  example: string | null;
  priority: Priority | null;
  need: string[];
  drop: string[];
  use: string[];
  skip: string[];
  tools: Record<string, string[]>;
  local: boolean;
  stack: string | null;
}

export const MAX_INTENT = 500;
export const STACK_ID_RE = /^stk_[a-z0-9]{8,40}$/;
const TOOL_RE = /^[A-Za-z0-9_.\-/:]{1,128}$/;

type Raw = Record<string, string | string[] | undefined>;
const all = (v: string | string[] | undefined): string[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const first = (v: string | string[] | undefined): string | undefined => all(v)[0];
const uniq = <T>(xs: T[]) => [...new Set(xs)];

export function parseBuilderState(params: Raw): BuilderState {
  const example = EXAMPLE_TASKS.find((t) => t.id === first(params.example)) ?? null;
  const intent = (first(params.intent)?.trim() || example?.intent || "").slice(0, MAX_INTENT);
  const priority = PRIORITIES.find((p) => p === first(params.priority)) ?? null;
  const caps = (k: string) => uniq(all(params[k]).filter((s) => getCapability(s))).slice(0, 12);
  const servers = (k: string) =>
    uniq(all(params[k]).filter((s) => s.length <= 200 && REGISTRY_NAME_RE.test(s))).slice(0, 20);

  const use = servers("use");
  const tools: Record<string, string[]> = {};
  for (const entry of all(params.tools).slice(0, 20)) {
    const i = entry.indexOf("~");
    if (i < 0) continue;
    const server = entry.slice(0, i);
    if (!REGISTRY_NAME_RE.test(server)) continue;
    const list = entry.slice(i + 1);
    tools[server] = list === "" ? [] : uniq(list.split(",").filter((t) => TOOL_RE.test(t))).slice(0, 50);
  }
  // `cap` comes from the add-capability form, which also carries the current
  // state (including any earlier `drop`): the new choice wins.
  const chosen = caps("cap");
  const need = uniq([...caps("need"), ...chosen]).slice(0, 12);
  const drop = caps("drop").filter((c) => !chosen.includes(c));
  const added = parseAdd(first(params.add));
  if (added) {
    if (!use.includes(added.server)) use.push(added.server);
    if (!tools[added.server]) tools[added.server] = [added.tool];
  }
  return {
    intent,
    example: example?.id ?? null,
    priority,
    need,
    drop,
    use,
    skip: servers("skip").filter((s) => !use.includes(s)),
    tools,
    local: first(params.local) === "1",
    stack: STACK_ID_RE.test(first(params.stack) ?? "") ? first(params.stack)! : null,
  };
}

/** Serializes state in a stable order. `add` is folded into use/tools. */
export function builderQuery(s: BuilderState): string {
  const q = new URLSearchParams();
  if (s.intent) q.set("intent", s.intent);
  if (s.priority) q.set("priority", s.priority);
  for (const c of s.need) q.append("need", c);
  for (const c of s.drop) q.append("drop", c);
  for (const n of s.use) q.append("use", n);
  for (const n of s.skip) q.append("skip", n);
  for (const [server, list] of Object.entries(s.tools).sort(([a], [b]) => a.localeCompare(b))) {
    q.append("tools", `${server}~${list.join(",")}`);
  }
  if (s.local) q.set("local", "1");
  if (s.stack) q.set("stack", s.stack);
  return q.toString();
}

export function builderHref(s: BuilderState, patch: Partial<BuilderState> = {}): string {
  const qs = builderQuery({ ...s, ...patch });
  return qs ? `/builder?${qs}` : "/builder";
}

const without = <T>(xs: readonly T[], x: T) => xs.filter((y) => y !== x);

/** State transitions used by the builder's links. Each returns a new state. */
export const transitions = {
  addCapability: (s: BuilderState, cap: string): Partial<BuilderState> => ({
    need: uniq([...s.need, cap]),
    drop: without(s.drop, cap),
  }),
  removeCapability: (s: BuilderState, cap: string): Partial<BuilderState> => ({
    need: without(s.need, cap),
    drop: uniq([...s.drop, cap]),
  }),
  /** Replace `current` with `next` for a capability: keep next, exclude current. */
  replaceServer: (s: BuilderState, current: string, next: string): Partial<BuilderState> => ({
    use: uniq([...without(s.use, current), next]),
    skip: uniq([...without(s.skip, next), current]),
  }),
  removeServer: (s: BuilderState, server: string): Partial<BuilderState> => {
    const tools = { ...s.tools };
    delete tools[server];
    return { use: without(s.use, server), skip: uniq([...s.skip, server]), tools };
  },
  restoreServer: (s: BuilderState, server: string): Partial<BuilderState> => ({ skip: without(s.skip, server) }),
  setTools: (s: BuilderState, server: string, list: string[]): Partial<BuilderState> => ({
    tools: { ...s.tools, [server]: list },
  }),
};
