import { describe, expect, it } from "vitest";
import {
  cleanText,
  dedupeLatest,
  httpsUrlOrNull,
  normalizeEntry,
  parseEntry,
  publisherFor,
  type RegistryEntry,
} from "./registry";

const meta = (over: Record<string, unknown> = {}) => ({
  "io.modelcontextprotocol.registry/official": {
    status: "active",
    isLatest: true,
    publishedAt: "2026-11-19T20:45:09.888185Z",
    updatedAt: "2026-11-19T20:45:09.888185Z",
    ...over,
  },
});

const entry = (server: Record<string, unknown>, m = meta()): RegistryEntry => {
  const parsed = parseEntry({ server: { version: "1.0.0", ...server }, _meta: m });
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.entry;
};

describe("normalizeEntry", () => {
  it("maps a remote-only server with no declared headers", () => {
    const row = normalizeEntry(
      entry({
        name: "com.example/search",
        title: "Example Search",
        description: "Web search over an example index with ranked results.",
        repository: { url: "https://github.com/example/search", source: "github" },
        websiteUrl: "https://example.com",
        remotes: [{ type: "streamable-http", url: "https://mcp.example.com/mcp" }],
      }),
    );
    expect(row).toMatchObject({
      namespace: "com.example",
      hasRemote: true,
      remoteTransports: ["streamable_http"],
      credentialsDeclared: false,
      completeness: 5,
      status: "active",
      sourceUrl: "https://registry.modelcontextprotocol.io/v0/servers/com.example%2Fsearch/versions/1.0.0",
    });
    expect(row.contentHash).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it("detects declared credentials on remotes and packages", () => {
    const remote = normalizeEntry(
      entry({
        name: "com.example/a",
        remotes: [
          { type: "sse", url: "https://a.example.com/sse", headers: [{ name: "Authorization", isSecret: true }] },
        ],
      }),
    );
    expect(remote.credentialsDeclared).toBe(true);
    expect(remote.remoteTransports).toEqual(["sse"]);

    const pkg = normalizeEntry(
      entry({
        name: "com.example/b",
        packages: [
          {
            registryType: "npm",
            identifier: "example-b",
            transport: { type: "stdio" },
            environmentVariables: [{ name: "B_API_KEY", isSecret: true }],
          },
        ],
      }),
    );
    expect(pkg).toMatchObject({ hasRemote: false, credentialsDeclared: true, packageRegistries: ["npm"] });
  });

  it("drops non-https URLs and unknown transports instead of storing them", () => {
    const row = normalizeEntry(
      entry({
        name: "com.example/c",
        websiteUrl: "http://example.com",
        repository: { url: "javascript:alert(1)" },
        remotes: [
          { type: "streamable-http", url: "http://insecure.example.com/mcp" },
          { type: "websocket", url: "https://ws.example.com" },
        ],
      }),
    );
    expect(row).toMatchObject({ websiteUrl: null, repositoryUrl: null, remotes: [], hasRemote: false });
  });

  it("hashes content independently of key order", () => {
    const a = normalizeEntry(entry({ name: "com.example/d", title: "D", description: "x" }));
    const b = normalizeEntry(entry({ description: "x", title: "D", name: "com.example/d" }));
    expect(a.contentHash).toBe(b.contentHash);
  });
});

describe("parseEntry", () => {
  it("skips declared values with empty names instead of rejecting the server", () => {
    const row = normalizeEntry(
      entry({
        name: "com.example/f",
        packages: [
          {
            registryType: "npm",
            identifier: "f",
            environmentVariables: [{ name: "" }, { name: "F_KEY", isSecret: true }],
          },
        ],
      }),
    );
    expect(row.packages[0].envVars.map((v) => v.name)).toEqual(["F_KEY"]);
  });

  it("rejects malformed names", () => {
    for (const name of ["no-slash", "../etc/passwd", "a/b/c", "com.example/<script>"]) {
      expect(parseEntry({ server: { name, version: "1" }, _meta: meta() }).ok).toBe(false);
    }
  });
});

describe("dedupeLatest", () => {
  it("keeps only latest-flagged entries, one per name", () => {
    const old = entry({ name: "com.example/e", version: "1.0.0" }, meta({ isLatest: false }));
    const latest = entry({ name: "com.example/e", version: "2.0.0" });
    expect(dedupeLatest([old, latest]).map((e) => e.server.version)).toEqual(["2.0.0"]);
  });
});

describe("text and URL hygiene", () => {
  it("strips control and bidi-override characters and caps length", () => {
    expect(cleanText("safe‮txt.exe\u0007  text", 100)).toBe("safetxt.exe text");
    expect(cleanText("x".repeat(20), 10)).toHaveLength(10);
  });

  it("accepts only https URLs without credentials", () => {
    expect(httpsUrlOrNull("https://example.com/a")).toBe("https://example.com/a");
    expect(httpsUrlOrNull("http://example.com")).toBeNull();
    expect(httpsUrlOrNull("https://user:pass@example.com")).toBeNull();
    expect(httpsUrlOrNull("not a url")).toBeNull();
  });

  it("derives publisher identity from the namespace", () => {
    expect(publisherFor("io.github.firecrawl")).toEqual({
      namespace: "io.github.firecrawl",
      verification: "github",
      displayName: "@firecrawl",
    });
    expect(publisherFor("ai.exa")).toMatchObject({ verification: "domain", displayName: "exa.ai" });
  });
});
