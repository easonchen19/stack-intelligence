import { describe, expect, it } from "vitest";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { discoverTools, guardedFetch, normalizeTool } from "./discover";

const ENDPOINT = "https://mcp.example.test/mcp";
const approved = [{ url: ENDPOINT }];
const publicDns = async () => ["93.184.216.34"];

describe("guardedFetch", () => {
  it("refuses endpoints that are not approved", async () => {
    const f = guardedFetch({ approved, resolve: publicDns, baseFetch: async () => new Response("{}") });
    await expect(f("https://evil.example.test/mcp", { method: "POST" })).rejects.toThrow(/discovery policy/);
  });

  it("refuses hosts that resolve to private addresses", async () => {
    const f = guardedFetch({ approved, resolve: async () => ["10.0.0.5"], baseFetch: async () => new Response("{}") });
    await expect(f(ENDPOINT, { method: "POST" })).rejects.toThrow(/private address/);
  });

  it("refuses redirects and never opens GET streams", async () => {
    let calls = 0;
    const f = guardedFetch({
      approved,
      resolve: publicDns,
      baseFetch: async () => {
        calls++;
        return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } });
      },
    });
    await expect(f(ENDPOINT, { method: "POST" })).rejects.toThrow(/redirect/);
    expect((await f(ENDPOINT, { method: "GET" })).status).toBe(405);
    expect(calls).toBe(1);
  });

  it("strips credentials from outgoing requests", async () => {
    let seen: Headers | undefined;
    const f = guardedFetch({
      approved,
      resolve: publicDns,
      baseFetch: async (_u, init) => {
        seen = new Headers(init?.headers);
        return new Response("{}");
      },
    });
    await f(ENDPOINT, { method: "POST", headers: { authorization: "Bearer secret", cookie: "a=b" } });
    expect(seen?.get("authorization")).toBeNull();
    expect(seen?.get("cookie")).toBeNull();
  });
});

describe("normalizeTool", () => {
  it("rejects invalid names and non-object schemas", () => {
    expect(normalizeTool({ name: "bad name!", inputSchema: { type: "object" } })).toHaveProperty("rejected");
    expect(normalizeTool({ name: "ok", inputSchema: { type: "string" } })).toHaveProperty("rejected");
    const huge = { type: "object", description: "x".repeat(200_000) };
    expect(normalizeTool({ name: "ok", inputSchema: huge })).toHaveProperty("rejected");
  });

  it("keeps schemas verbatim and cleans text", () => {
    const tool = normalizeTool({
      name: "web_search",
      description: "Search‮ the web",
      inputSchema: { type: "object", properties: { q: { type: "string" } }, required: ["q"] },
    });
    expect(tool).toMatchObject({ name: "web_search", description: "Search the web" });
    expect(tool).toHaveProperty("inputSchema.required", ["q"]);
  });
});

describe("discoverTools (in-process MCP server)", () => {
  it("lists tools through the guarded transport", async () => {
    const handler = createMcpHandler(() => {
      const server = new McpServer({ name: "fixture-server", version: "9.9.9" });
      server.registerTool(
        "lookup_company",
        {
          title: "Lookup company",
          description: "Return a company profile.",
          inputSchema: z.object({ domain: z.string() }),
          annotations: { readOnlyHint: true },
        },
        async () => ({ content: [{ type: "text", text: "{}" }] }),
      );
      return server;
    });
    const result = await discoverTools(
      { url: ENDPOINT },
      { approved, resolve: publicDns, baseFetch: async (url, init) => handler.fetch(new Request(url, init)) },
    );
    expect(result.tools.map((t) => t.name)).toEqual(["lookup_company"]);
    expect(result.tools[0]).toMatchObject({
      title: "Lookup company",
      annotations: { readOnlyHint: true },
      inputSchema: { type: "object", required: ["domain"] },
    });
    expect(result.protocolVersion).toBeTruthy();
  });
});
