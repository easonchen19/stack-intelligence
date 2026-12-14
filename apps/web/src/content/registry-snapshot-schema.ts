import { z } from "zod";

/**
 * Official MCP Registry servers published by the providers in our first
 * planned benchmark (Optivio Lab pilot). Identified by registry search and
 * selected because each is published under the provider's own namespace.
 */
export const TRACKED_SERVERS = [
  { name: "io.github.tavily-ai/tavily-mcp", provider: "Tavily" },
  { name: "ai.exa/exa", provider: "Exa" },
  { name: "io.github.firecrawl/firecrawl-mcp-server", provider: "Firecrawl" },
  { name: "io.github.brave/brave-search-mcp-server", provider: "Brave Search" },
] as const;

const Count = z.number().int().nonnegative();

export const RegistrySnapshot = z.object({
  schemaVersion: z.literal(1),
  source: z.object({
    kind: z.literal("official_mcp_registry"),
    name: z.string(),
    url: z.url({ protocol: /^https$/ }),
  }),
  observedAt: z.iso.datetime({ offset: true }),
  pagesFetched: Count,
  totals: z.object({
    latestEntries: Count,
    active: Count,
    deprecated: Count,
    withRemote: Count,
    packageOnly: Count,
    remoteAndPackage: Count,
    remoteDeclaresRequiredHeaders: Count,
    namespaces: Count,
  }),
  packagesByRegistry: z.record(z.string(), Count),
  tracked: z.array(
    z.union([
      z.object({
        name: z.string(),
        provider: z.string(),
        found: z.literal(true),
        version: z.string(),
        status: z.string(),
        remotes: Count,
        packages: Count,
        repositoryUrl: z.string().optional(),
        publishedAt: z.string().optional(),
      }),
      z.object({ name: z.string(), provider: z.string(), found: z.literal(false) }),
    ]),
  ),
});
export type RegistrySnapshot = z.infer<typeof RegistrySnapshot>;
