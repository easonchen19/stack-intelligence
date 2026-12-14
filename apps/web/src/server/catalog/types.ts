import type { DeclaredValue, PackageRow, RemoteRow } from "@/catalog/registry";

export interface PublisherSummary {
  namespace: string;
  verification: "github" | "domain";
  displayName: string;
}

export interface ServerListItem {
  name: string;
  title: string | null;
  description: string;
  version: string;
  status: "active" | "deprecated" | "deleted";
  hasRemote: boolean;
  remoteTransports: string[];
  packageRegistries: string[];
  credentialsDeclared: boolean;
  completeness: number;
  registryUpdatedAt: string | null;
  publisher: PublisherSummary;
  toolCount: number;
  capabilities: string[];
}

export interface CapabilityMapping {
  capability: string;
  method: "keyword" | "curated";
  evidence: string;
}

export interface ToolSummary {
  serverName: string;
  name: string;
  title: string | null;
  description: string;
  readOnlyHint: boolean | null;
  capabilities: string[];
}

export interface ServerDetail extends Omit<ServerListItem, "capabilities"> {
  websiteUrl: string | null;
  repositoryUrl: string | null;
  remotes: RemoteRow[];
  packages: PackageRow[];
  publishedAt: string | null;
  firstObservedAt: string;
  lastObservedAt: string;
  sourceUrl: string;
  sourceId: string;
  dataClass: string;
  contentHash: string;
  capabilities: readonly CapabilityMapping[];
  tools: ToolSummary[];
  toolsDiscoveredAt: string | null;
  toolsProtocolVersion: string | null;
  toolsEndpoint: string | null;
}

export interface ToolDetail {
  serverName: string;
  name: string;
  title: string | null;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown> | null;
  annotations: Record<string, unknown> | null;
  serverVersion: string;
  serverReportedVersion: string | null;
  protocolVersion: string | null;
  endpointUrl: string;
  discoveredAt: string;
  contentHash: string;
  sourceId: string;
  dataClass: string;
  server: { title: string | null; publisher: PublisherSummary; status: string };
  capabilities: readonly CapabilityMapping[];
  alternatives: (ToolSummary & { sharedCapability: string })[];
  complements: (ToolSummary & { viaCapability: string })[];
}

export interface CapabilityStats {
  slug: string;
  name: string;
  description: string;
  category: string;
  serverCount: number;
  toolCount: number;
}

export interface CatalogStatus {
  registry: { finishedAt: string; written: number; mode: string } | null;
  discovery: { finishedAt: string; written: number } | null;
  activeServers: number;
  tools: number;
  toolServers: number;
}

export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type { DeclaredValue };
