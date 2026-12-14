import { lookup } from "node:dns/promises";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { cleanText, sha256, stableStringify } from "../../src/catalog/registry";
import { checkEndpoint, isPrivateAddress, type ApprovedEndpoint } from "../../src/catalog/discovery-policy";
import { USER_AGENT } from "../../src/server/catalog/registry-client";

/**
 * tools/list discovery against approved endpoints only (see discovery-policy).
 *
 * The SDK is given a guarded fetch that, for every request:
 * - re-checks the URL against the approved list (no redirects are followed);
 * - resolves the host and refuses private, loopback or reserved addresses;
 * - refuses long-lived GET streams (discovery needs request/response only);
 * - caps response size and time.
 * No credentials are ever sent. Tool text and schemas are untrusted data.
 */

const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_SCHEMA_BYTES = 128 * 1024;
const MAX_TOOLS = 500;
const REQUEST_TIMEOUT_MS = 20_000;

export interface DiscoveredTool {
  name: string;
  title: string | null;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown> | null;
  annotations: Record<string, unknown> | null;
  contentHash: string;
}

export interface DiscoveryResult {
  endpoint: string;
  protocolVersion: string | null;
  serverReportedVersion: string | null;
  tools: DiscoveredTool[];
  rejected: { name: string; reason: string }[];
}

export interface GuardOptions {
  approved: readonly { url: string }[];
  /** DNS resolver; injectable for tests. */
  resolve?: (host: string) => Promise<string[]>;
  /** Underlying fetch; injectable for tests (e.g. an in-process MCP server). */
  baseFetch?: typeof fetch;
}

const defaultResolve = async (host: string) => (await lookup(host, { all: true })).map((a) => a.address);
const behindEgressProxy = () => Boolean(process.env.HTTPS_PROXY || process.env.https_proxy);

async function readCapped(res: Response): Promise<Uint8Array<ArrayBuffer>> {
  if (!res.body) return new Uint8Array(new ArrayBuffer(0));
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new Error("response exceeded size limit");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export function guardedFetch(opts: GuardOptions): typeof fetch {
  const resolve = opts.resolve ?? defaultResolve;
  const baseFetch = opts.baseFetch ?? fetch;
  return async (input, init) => {
    const target = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const policy = checkEndpoint(target, opts.approved);
    if (!policy.ok) throw new Error(`Blocked by discovery policy: ${policy.reason}`);
    const host = policy.url.hostname;
    let addresses: string[] = [];
    try {
      addresses = await resolve(host);
    } catch (err) {
      // Behind an egress proxy the proxy resolves and enforces its own
      // allowlist; without one, an unresolvable host is refused.
      if (!behindEgressProxy()) throw err;
    }
    if (addresses.some(isPrivateAddress)) throw new Error(`Blocked: ${host} resolves to a private address`);
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET") {
      // Discovery never needs the server-initiated SSE stream.
      return new Response(null, { status: 405, statusText: "Method Not Allowed" });
    }
    const headers = new Headers(init?.headers);
    headers.set("user-agent", USER_AGENT);
    headers.delete("authorization");
    headers.delete("cookie");
    const res = await baseFetch(target, {
      ...init,
      headers,
      redirect: "manual",
      signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) throw new Error(`Blocked: redirect from ${host}`);
    const body = await readCapped(res);
    return new Response(body.byteLength > 0 ? body : null, { status: res.status, headers: res.headers });
  };
}

function jsonSize(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value ?? null));
}

function cleanMultiline(value: string | undefined, max: number): string {
  if (!value) return "";
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "");
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned.trim();
}

export function normalizeTool(raw: {
  name: string;
  title?: string;
  description?: string;
  inputSchema: unknown;
  outputSchema?: unknown;
  annotations?: unknown;
}): DiscoveredTool | { rejected: string } {
  if (!/^[A-Za-z0-9_.\-/]{1,128}$/.test(raw.name)) return { rejected: "tool name outside the allowed character set" };
  const input = raw.inputSchema as Record<string, unknown> | undefined;
  if (!input || typeof input !== "object" || input.type !== "object")
    return { rejected: "inputSchema root is not an object" };
  if (jsonSize(input) > MAX_SCHEMA_BYTES || jsonSize(raw.outputSchema) > MAX_SCHEMA_BYTES) {
    return { rejected: "schema exceeds size limit" };
  }
  const output =
    raw.outputSchema && typeof raw.outputSchema === "object" ? (raw.outputSchema as Record<string, unknown>) : null;
  const annotations =
    raw.annotations && typeof raw.annotations === "object" ? (raw.annotations as Record<string, unknown>) : null;
  const tool = {
    name: raw.name,
    title: cleanText(raw.title, 300) || null,
    description: cleanMultiline(raw.description, 10_000),
    inputSchema: input,
    outputSchema: output,
    annotations,
  };
  return { ...tool, contentHash: sha256(stableStringify(tool)) };
}

export async function discoverTools(
  endpoint: Pick<ApprovedEndpoint, "url">,
  guard: GuardOptions,
): Promise<DiscoveryResult> {
  const client = new Client(
    { name: "stack-intelligence-catalog", version: "0.1.0" },
    { versionNegotiation: { mode: "auto" }, listMaxPages: 10 },
  );
  const transport = new StreamableHTTPClientTransport(new URL(endpoint.url), {
    fetch: guardedFetch(guard),
    reconnectionOptions: {
      maxReconnectionDelay: 1000,
      initialReconnectionDelay: 500,
      reconnectionDelayGrowFactor: 1,
      maxRetries: 0,
    },
  });
  try {
    await client.connect(transport, { timeout: REQUEST_TIMEOUT_MS });
    const listed = await client.listTools(undefined, { timeout: REQUEST_TIMEOUT_MS });
    const tools: DiscoveredTool[] = [];
    const rejected: { name: string; reason: string }[] = [];
    for (const raw of listed.tools.slice(0, MAX_TOOLS)) {
      const result = normalizeTool(raw);
      if ("rejected" in result) rejected.push({ name: String(raw.name).slice(0, 128), reason: result.rejected });
      else tools.push(result);
    }
    const info = client.getServerVersion();
    return {
      endpoint: endpoint.url,
      protocolVersion: client.getNegotiatedProtocolVersion() ?? null,
      serverReportedVersion: info?.version ? cleanText(info.version, 100) : null,
      tools,
      rejected,
    };
  } finally {
    await transport.terminateSession().catch(() => undefined);
    await client.close().catch(() => undefined);
  }
}
