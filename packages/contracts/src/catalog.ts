import { z } from "zod";
import { HttpsUrl, IsoDateTime, Slug } from "./primitives";
import { Provenance } from "./provenance";

/**
 * Catalog entities. Publishers, servers, tools and normalized capabilities are
 * distinct entities. Field shapes follow the Official MCP Registry
 * `server.json` format (schema 2025-12-11) where applicable.
 *
 * Note: the Official MCP Registry describes servers, not their tools. Tool
 * records come from authorized `tools/list` discovery or other attributed
 * catalogs, and carry their own provenance.
 */

export const Transport = z.enum(["stdio", "streamable_http", "sse"]);
export type Transport = z.infer<typeof Transport>;

export const AuthKind = z.enum(["none", "api_key", "oauth", "unknown"]);
export type AuthKind = z.infer<typeof AuthKind>;

export const PackageRegistry = z.enum(["npm", "pypi", "oci", "nuget", "mcpb", "other"]);
export type PackageRegistry = z.infer<typeof PackageRegistry>;

export const ServerStatus = z.enum(["active", "deprecated", "deleted"]);
export type ServerStatus = z.infer<typeof ServerStatus>;

export const Publisher = z.object({
  id: z.string().min(1),
  slug: Slug,
  name: z.string().min(1).max(200),
  /** Registry namespace, e.g. `io.github.example` or `com.example`. */
  namespace: z.string().min(1).max(200),
  websiteUrl: HttpsUrl.optional(),
  provenance: Provenance,
});
export type Publisher = z.infer<typeof Publisher>;

export const RemoteEndpoint = z.object({
  transport: z.enum(["streamable_http", "sse"]),
  url: HttpsUrl,
  /** True when the registry declares required headers (usually credentials). */
  requiresHeaders: z.boolean(),
});
export type RemoteEndpoint = z.infer<typeof RemoteEndpoint>;

export const PackageRef = z.object({
  registry: PackageRegistry,
  identifier: z.string().min(1).max(300),
  version: z.string().min(1).max(100).optional(),
  transport: Transport,
});
export type PackageRef = z.infer<typeof PackageRef>;

export const McpServer = z.object({
  id: z.string().min(1),
  slug: Slug,
  /** Canonical registry name, e.g. `ac.compare/air-conditioners`. */
  registryName: z.string().min(1).max(300),
  title: z.string().min(1).max(300),
  description: z.string().max(4000),
  publisherId: z.string().min(1),
  latestVersion: z.string().min(1).max(100),
  websiteUrl: HttpsUrl.optional(),
  repositoryUrl: HttpsUrl.optional(),
  remotes: z.array(RemoteEndpoint),
  packages: z.array(PackageRef),
  auth: AuthKind,
  license: z.string().min(1).max(100).optional(),
  status: ServerStatus,
  provenance: Provenance,
});
export type McpServer = z.infer<typeof McpServer>;

export const ServerVersion = z.object({
  serverId: z.string().min(1),
  version: z.string().min(1).max(100),
  publishedAt: IsoDateTime.optional(),
  isLatest: z.boolean(),
  status: ServerStatus,
  provenance: Provenance,
});
export type ServerVersion = z.infer<typeof ServerVersion>;

/**
 * MCP tool annotations. These are hints self-reported by the publisher and are
 * treated as untrusted: they inform UI labels, never security decisions.
 */
export const ToolAnnotations = z.object({
  title: z.string().max(300).optional(),
  readOnlyHint: z.boolean().optional(),
  destructiveHint: z.boolean().optional(),
  idempotentHint: z.boolean().optional(),
  openWorldHint: z.boolean().optional(),
});
export type ToolAnnotations = z.infer<typeof ToolAnnotations>;

/** A JSON Schema object whose root type is "object", as MCP requires for inputSchema. */
export const ObjectJsonSchema = z
  .record(z.string(), z.unknown())
  .refine((schema) => schema.type === "object", { message: 'Tool schemas must have root type "object"' });

export const McpTool = z.object({
  id: z.string().min(1),
  slug: Slug,
  serverId: z.string().min(1),
  /** Server version the tool list was observed on. */
  serverVersion: z.string().min(1).max(100),
  /** Exact tool name as exposed by the server. Preserved verbatim. */
  name: z.string().min(1).max(256),
  title: z.string().max(300).optional(),
  description: z.string().max(10000),
  inputSchema: ObjectJsonSchema,
  outputSchema: ObjectJsonSchema.optional(),
  annotations: ToolAnnotations.optional(),
  capabilityIds: z.array(z.string().min(1)),
  provenance: Provenance,
});
export type McpTool = z.infer<typeof McpTool>;

export const Capability = z.object({
  id: z.string().min(1),
  slug: Slug,
  name: z.string().min(1).max(120),
  description: z.string().max(1000),
  category: z.string().min(1).max(80),
});
export type Capability = z.infer<typeof Capability>;

/**
 * Relationship between two tools. Functional similarity ("alternative") does
 * not imply the tools are interchangeable; `basis` records why we believe it.
 */
export const ToolRelationship = z
  .object({
    fromToolId: z.string().min(1),
    toToolId: z.string().min(1),
    kind: z.enum(["alternative", "complementary"]),
    basis: z.enum(["capability_overlap", "observed_composition", "controlled_experiment"]),
    note: z.string().max(500).optional(),
  })
  .refine((rel) => rel.fromToolId !== rel.toToolId, { message: "A tool cannot relate to itself" });
export type ToolRelationship = z.infer<typeof ToolRelationship>;
