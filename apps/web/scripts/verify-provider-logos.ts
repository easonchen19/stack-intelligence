/**
 * Re-check every homepage provider logo against the Official MCP Registry
 * and record the result in src/content/provider-logos.verified.json.
 *
 *   pnpm --filter web logos:verify   (NODE_USE_ENV_PROXY=1 behind a proxy)
 *
 * A logo stays only while its server is active and published under the
 * provider's own namespace. The unit test in provider-logos.test.ts enforces it.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { REGISTRY_ORIGIN, registryVersionUrl } from "../src/catalog/registry";
import { PROVIDER_LOGOS } from "../src/content/provider-logos";

const OFFICIAL = "io.modelcontextprotocol.registry/official";

async function check(server: string) {
  const res = await fetch(registryVersionUrl(server, "latest"), {
    headers: { "user-agent": "StackIntelligenceCatalog/0.1", accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return { name: server, found: false as const, httpStatus: res.status };
  const body = (await res.json()) as {
    server?: { name?: string; version?: string };
    _meta?: Record<string, { status?: string; isLatest?: boolean }>;
  };
  const meta = body._meta?.[OFFICIAL];
  if (body.server?.name !== server || !body.server.version || !meta?.status) {
    return { name: server, found: false as const, httpStatus: res.status };
  }
  return { name: server, found: true as const, version: body.server.version, status: meta.status };
}

async function main() {
  const servers = [];
  for (const logo of Object.values(PROVIDER_LOGOS)) {
    const result = await check(logo.server);
    console.log(
      `${logo.provider.padEnd(10)} ${logo.server.padEnd(40)} ${result.found ? `${result.status} v${result.version}` : "NOT FOUND"}`,
    );
    servers.push(result);
  }
  const out = {
    source: { kind: "official_mcp_registry", url: REGISTRY_ORIGIN },
    observedAt: new Date().toISOString(),
    servers,
  };
  writeFileSync(resolve(__dirname, "../src/content/provider-logos.verified.json"), `${JSON.stringify(out, null, 2)}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
