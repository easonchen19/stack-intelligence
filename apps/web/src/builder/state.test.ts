import { describe, expect, it } from "vitest";
import { EXAMPLE_TASKS } from "@/content/home";
import { builderHref, builderQuery, MAX_INTENT, parseBuilderState, transitions } from "./state";

describe("builder state", () => {
  it("fills the objective from a homepage example, and a typed objective wins", () => {
    const ex = EXAMPLE_TASKS[0]!;
    expect(parseBuilderState({ example: ex.id }).intent).toBe(ex.intent);
    expect(parseBuilderState({ example: ex.id, intent: "my own" }).intent).toBe("my own");
    expect(parseBuilderState({ example: "nope" }).example).toBeNull();
  });

  it("bounds and validates everything, dropping invalid values", () => {
    const s = parseBuilderState({
      intent: "a".repeat(2000),
      priority: "fastest",
      need: ["web-search", "not-a-capability", "web-search"],
      use: ["com.example/search", "<script>", "x".repeat(300)],
      tools: ["com.example/search~web_search,bad tool,web_search", "no-tilde", "bad name~x"],
      local: "yes",
    });
    expect(s.intent).toHaveLength(MAX_INTENT);
    expect(s.priority).toBeNull();
    expect(s.need).toEqual(["web-search"]);
    expect(s.use).toEqual(["com.example/search"]);
    expect(s.tools).toEqual({ "com.example/search": ["web_search"] });
    expect(s.local).toBe(false);
  });

  it("folds a tool-page add into a pinned server with that tool selected", () => {
    const s = parseBuilderState({ add: "com.example/search/web_search" });
    expect(s.use).toEqual(["com.example/search"]);
    expect(s.tools).toEqual({ "com.example/search": ["web_search"] });
  });

  it("lets the add-capability form override an earlier removal", () => {
    const s = parseBuilderState({ drop: ["database", "web-search"], cap: "database" });
    expect(s.need).toEqual(["database"]);
    expect(s.drop).toEqual(["web-search"]);
  });

  it("keeps a valid stack id across links, and drops anything else", () => {
    const s = parseBuilderState({ intent: "x", stack: "stk_abcd1234" });
    expect(s.stack).toBe("stk_abcd1234");
    expect(builderHref(s, transitions.addCapability(s, "database"))).toContain("stack=stk_abcd1234");
    expect(parseBuilderState({ stack: "stk_../../etc" }).stack).toBeNull();
  });

  it("never both keeps and excludes the same server", () => {
    expect(parseBuilderState({ use: "com.example/a", skip: ["com.example/a", "com.example/b"] }).skip).toEqual([
      "com.example/b",
    ]);
  });

  it("round-trips through the URL in a stable order", () => {
    const s = parseBuilderState({
      intent: "search the web",
      priority: "simplicity",
      need: "database",
      use: "com.example/search",
      tools: ["org.example/z~", "com.example/search~web_search"],
      local: "1",
    });
    const q = builderQuery(s);
    expect(parseBuilderState(Object.fromEntries(groupParams(q)))).toEqual({ ...s, example: null });
    expect(q.indexOf("tools=com.example")).toBeLessThan(q.indexOf("tools=org.example"));
    expect(builderHref(parseBuilderState({}))).toBe("/builder");
  });

  it("transitions are pure and consistent", () => {
    const s = parseBuilderState({ need: "database", use: "com.example/a", tools: "com.example/a~x" });
    expect(transitions.removeCapability(s, "database")).toEqual({ need: [], drop: ["database"] });
    expect(transitions.addCapability({ ...s, drop: ["web-search"] }, "web-search")).toEqual({
      need: ["database", "web-search"],
      drop: [],
    });
    expect(transitions.removeServer(s, "com.example/a")).toEqual({ use: [], skip: ["com.example/a"], tools: {} });
    expect(transitions.replaceServer(s, "com.example/a", "com.example/b")).toEqual({
      use: ["com.example/b"],
      skip: ["com.example/a"],
    });
    expect(s.use).toEqual(["com.example/a"]);
  });
});

function groupParams(q: string): [string, string | string[]][] {
  const map = new Map<string, string[]>();
  for (const [k, v] of new URLSearchParams(q)) map.set(k, [...(map.get(k) ?? []), v]);
  return [...map].map(([k, v]) => [k, v.length === 1 ? v[0]! : v]);
}
