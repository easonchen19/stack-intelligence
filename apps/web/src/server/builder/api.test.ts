import { describe, expect, it } from "vitest";
import { BuilderInput, readJson, stateFromInput } from "./api";

const req = (body: string, type = "application/json", length?: number) =>
  new Request("http://localhost/api/recommendations", {
    method: "POST",
    body,
    headers: { "content-type": type, ...(length !== undefined ? { "content-length": String(length) } : {}) },
  });

describe("readJson", () => {
  it("accepts a valid body and applies defaults", async () => {
    const r = await readJson(req(JSON.stringify({ objective: "search the web" })), BuilderInput);
    expect(r.ok && r.data).toMatchObject({ objective: "search the web", need: [], local: false });
  });

  it("requires JSON", async () => {
    const r = await readJson(req("objective=x", "text/plain"), BuilderInput);
    expect(!r.ok && r.response.status).toBe(415);
  });

  it("rejects oversized bodies by header and by actual size", async () => {
    const big = JSON.stringify({ objective: "a".repeat(20_000) });
    expect((await readJson(req(big, "application/json", 20_100), BuilderInput)) as unknown).toMatchObject({
      ok: false,
    });
    const r = await readJson(req(big), BuilderInput);
    expect(!r.ok && r.response.status).toBe(413);
  });

  it("names invalid fields without echoing their values", async () => {
    const r = await readJson(req(JSON.stringify({ objective: "x", evil: "<script>alert(1)</script>" })), BuilderInput);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.response.status).toBe(400);
    expect(await r.response.text()).not.toContain("<script>");
  });

  it("rejects malformed JSON", async () => {
    const r = await readJson(req("{"), BuilderInput);
    expect(!r.ok && r.response.status).toBe(400);
  });
});

describe("stateFromInput", () => {
  it("validates through the same rules as the builder URL", () => {
    const input = BuilderInput.parse({
      objective: "search",
      need: ["web-search", "not-real"],
      use: ["com.example/search", "bad name"],
      tools: { "com.example/search": ["web_search", "bad tool"] },
      local: true,
    });
    expect(stateFromInput(input)).toMatchObject({
      intent: "search",
      need: ["web-search"],
      use: ["com.example/search"],
      tools: { "com.example/search": ["web_search"] },
      local: true,
    });
  });
});
