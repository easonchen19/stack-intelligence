import { createHash } from "node:crypto";
import { z } from "zod";

/**
 * Official MCP Registry → catalog rows.
 *
 * The registry API (v0, server.json schema 2025-12-11) is parsed per entry so
 * one malformed record never discards a page. Normalization keeps only what
 * the catalog displays, HTTPS URLs only, with untrusted text cleaned and
 * length-capped. Nothing here performs I/O.
 */

export const REGISTRY_ORIGIN = "https://registry.modelcontextprotocol.io";
export const REGISTRY_SOURCE_ID = "official_mcp_registry";
const OFFICIAL_META = "io.modelcontextprotocol.registry/official";

// Declared header/variable names: an entry with an empty name is skipped, not
// the whole server (the registry accepts such entries).
const Header = z
  .object({
    name: z.string().max(200),
    description: z.string().optional(),
    isRequired: z.boolean().optional(),
    isSecret: z.boolean().optional(),
  })
  .passthrough();

const EnvVar = Header;

const Remote = z.object({ type: z.string(), url: z.string(), headers: z.array(Header).optional() }).passthrough();

const Package = z
  .object({
    registryType: z.string(),
    identifier: z.string().min(1),
    version: z.string().optional(),
    runtimeHint: z.string().optional(),
    transport: z.object({ type: z.string() }).passthrough().optional(),
    environmentVariables: z.array(EnvVar).optional(),
  })
  .passthrough();

/** Registry names: reverse-DNS namespace, one slash, server name. */
export const REGISTRY_NAME_RE = /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/;

export const RegistryServer = z
  .object({
    name: z.string().min(3).max(200).regex(REGISTRY_NAME_RE),
    title: z.string().optional(),
    description: z.string().optional(),
    version: z.string().min(1).max(100),
    websiteUrl: z.string().optional(),
    repository: z.object({ url: z.string().optional(), source: z.string().optional() }).passthrough().optional(),
    remotes: z.array(Remote).optional(),
    packages: z.array(Package).optional(),
  })
  .passthrough();

export const RegistryEntry = z.object({
  server: RegistryServer,
  _meta: z
    .object({
      [OFFICIAL_META]: z
        .object({
          status: z.enum(["active", "deprecated", "deleted"]),
          isLatest: z.boolean(),
          publishedAt: z.string().optional(),
          updatedAt: z.string().optional(),
        })
        .passthrough(),
    })
    .passthrough(),
});
export type RegistryEntry = z.infer<typeof RegistryEntry>;

export const RegistryPage = z.object({
  servers: z.array(z.unknown()),
  metadata: z.object({ nextCursor: z.string().nullish(), count: z.number().int().nonnegative() }).passthrough(),
});
export type RegistryPage = z.infer<typeof RegistryPage>;

export type RemoteTransport = "streamable_http" | "sse";
export type PackageRegistryType = "npm" | "pypi" | "oci" | "nuget" | "mcpb" | "cargo" | "other";

export interface DeclaredValue {
  name: string;
  required: boolean;
  secret: boolean;
}

export interface RemoteRow {
  transport: RemoteTransport;
  url: string;
  headers: DeclaredValue[];
}

export interface PackageRow {
  registry: PackageRegistryType;
  identifier: string;
  version: string | null;
  transport: string | null;
  runtimeHint: string | null;
  envVars: DeclaredValue[];
}

export interface PublisherRow {
  namespace: string;
  verification: "github" | "domain";
  displayName: string;
}

export interface ServerRow {
  name: string;
  namespace: string;
  title: string | null;
  description: string;
  version: string;
  status: "active" | "deprecated" | "deleted";
  websiteUrl: string | null;
  repositoryUrl: string | null;
  repositorySource: string | null;
  remotes: RemoteRow[];
  packages: PackageRow[];
  remoteTransports: RemoteTransport[];
  packageRegistries: PackageRegistryType[];
  hasRemote: boolean;
  credentialsDeclared: boolean;
  completeness: number;
  publishedAt: string | null;
  registryUpdatedAt: string | null;
  sourceUrl: string;
  contentHash: string;
}

// Control characters other than tab/newline, and Unicode bidi overrides, are
// stripped from all publisher-supplied text before storage.
const UNSAFE_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export function cleanText(value: string | undefined | null, max: number): string {
  if (!value) return "";
  const cleaned = value.replace(UNSAFE_CHARS, "").replace(/\s+/g, " ").trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1).trimEnd()}…` : cleaned;
}

/** Returns the URL only if it is a well-formed https URL without credentials. */
export function httpsUrlOrNull(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString().length <= 2000 ? value.trim() : null;
  } catch {
    return null;
  }
}

export function publisherFor(namespace: string): PublisherRow {
  const github = namespace.startsWith("io.github.");
  return {
    namespace,
    verification: github ? "github" : "domain",
    displayName: github ? `@${namespace.slice("io.github.".length)}` : namespace.split(".").reverse().join("."),
  };
}

const REGISTRY_TYPES: readonly PackageRegistryType[] = ["npm", "pypi", "oci", "nuget", "mcpb", "cargo"];

function declared(values: z.infer<typeof Header>[] | undefined): DeclaredValue[] {
  return (values ?? [])
    .filter((v) => v.name.trim().length > 0)
    .slice(0, 50)
    .map((v) => ({
      name: cleanText(v.name, 200),
      required: v.isRequired === true,
      secret: v.isSecret === true,
    }));
}

/** Stable JSON (sorted keys) for content hashing. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export const sha256 = (text: string) => `sha256:${createHash("sha256").update(text).digest("hex")}`;

export function registryVersionUrl(name: string, version: string): string {
  return `${REGISTRY_ORIGIN}/v0/servers/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`;
}

const isoOrNull = (value: string | undefined) => {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
};

export function normalizeEntry(entry: RegistryEntry): ServerRow {
  const { server } = entry;
  const meta = entry._meta[OFFICIAL_META];
  const namespace = server.name.split("/")[0];

  const remotes: RemoteRow[] = [];
  for (const remote of server.remotes ?? []) {
    const transport: RemoteTransport | null =
      remote.type === "streamable-http" ? "streamable_http" : remote.type === "sse" ? "sse" : null;
    const url = httpsUrlOrNull(remote.url);
    if (transport && url) remotes.push({ transport, url, headers: declared(remote.headers) });
  }

  const packages: PackageRow[] = (server.packages ?? []).slice(0, 20).map((pkg) => ({
    registry: (REGISTRY_TYPES as readonly string[]).includes(pkg.registryType)
      ? (pkg.registryType as PackageRegistryType)
      : "other",
    identifier: cleanText(pkg.identifier, 300),
    version: pkg.version ? cleanText(pkg.version, 100) : null,
    transport: pkg.transport?.type ? cleanText(pkg.transport.type, 40) : null,
    runtimeHint: pkg.runtimeHint ? cleanText(pkg.runtimeHint, 40) : null,
    envVars: declared(pkg.environmentVariables),
  }));

  const title = cleanText(server.title, 300) || null;
  const description = cleanText(server.description, 4000);
  const websiteUrl = httpsUrlOrNull(server.websiteUrl);
  const repositoryUrl = httpsUrlOrNull(server.repository?.url);
  const credentialsDeclared =
    remotes.some((r) => r.headers.some((h) => h.secret || h.required)) ||
    packages.some((p) => p.envVars.some((v) => v.secret));

  const completeness =
    Number(Boolean(title)) +
    Number(description.length >= 30) +
    Number(Boolean(repositoryUrl)) +
    Number(Boolean(websiteUrl)) +
    Number(remotes.length > 0 || packages.length > 0);

  return {
    name: server.name,
    namespace,
    title,
    description,
    version: cleanText(server.version, 100),
    status: meta.status,
    websiteUrl,
    repositoryUrl,
    repositorySource: server.repository?.source ? cleanText(server.repository.source, 40) : null,
    remotes,
    packages,
    remoteTransports: [...new Set(remotes.map((r) => r.transport))],
    packageRegistries: [...new Set(packages.map((p) => p.registry))],
    hasRemote: remotes.length > 0,
    credentialsDeclared,
    completeness,
    publishedAt: isoOrNull(meta.publishedAt),
    registryUpdatedAt: isoOrNull(meta.updatedAt),
    sourceUrl: registryVersionUrl(server.name, server.version),
    contentHash: sha256(stableStringify(server)),
  };
}

export type ParseOutcome = { ok: true; entry: RegistryEntry } | { ok: false; name: string | null; reason: string };

export function parseEntry(raw: unknown): ParseOutcome {
  const parsed = RegistryEntry.safeParse(raw);
  if (parsed.success) return { ok: true, entry: parsed.data };
  const name =
    raw && typeof raw === "object" && "server" in raw
      ? String((raw as { server?: { name?: unknown } }).server?.name ?? "") || null
      : null;
  return { ok: false, name, reason: parsed.error.issues[0]?.message ?? "invalid entry" };
}

/** Keeps one entry per server name: the latest flagged, most recently updated. */
export function dedupeLatest(entries: RegistryEntry[]): RegistryEntry[] {
  const byName = new Map<string, RegistryEntry>();
  for (const entry of entries) {
    if (!entry._meta[OFFICIAL_META].isLatest) continue;
    const prior = byName.get(entry.server.name);
    const updated = (e: RegistryEntry) => Date.parse(e._meta[OFFICIAL_META].updatedAt ?? "") || 0;
    if (!prior || updated(entry) >= updated(prior)) byName.set(entry.server.name, entry);
  }
  return [...byName.values()];
}
