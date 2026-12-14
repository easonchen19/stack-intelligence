import { StackManifest } from "@stack-intel/contracts";
import type { Recommendation } from "./types";

/**
 * Builds a StackManifest from a server-computed recommendation. Servers whose
 * tools were observed carry the explicit tool selection; others are
 * "pending_discovery" (nothing is exposed until tools are listed and chosen).
 * Write tools are off: initial integrations are read-only.
 */
export interface ManifestMeta {
  id: string;
  revision: number;
  name?: string;
  createdAt: string;
  updatedAt: string;
}

export function stackName(objective: string): string {
  const clean = objective
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^an? (agent|coding agent) that /i, "");
  if (!clean) return "Untitled stack";
  // Cut long objectives at a word boundary so names never end mid-word.
  const cut = clean.slice(0, 60);
  const space = cut.lastIndexOf(" ");
  const short = clean.length > 60 ? `${(space > 30 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…` : clean;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

export function buildManifest(rec: Recommendation, meta: ManifestMeta): StackManifest | null {
  const servers = rec.picks
    .filter((p) => p.server.tools.length === 0 || p.selectedTools.length > 0)
    .map((p) =>
      p.server.tools.length > 0
        ? {
            serverId: p.server.name,
            serverVersion: p.server.version,
            toolSelection: "explicit" as const,
            selectedTools: p.selectedTools,
            covers: p.covers.map((c) => c.capability),
          }
        : {
            serverId: p.server.name,
            serverVersion: p.server.version,
            toolSelection: "pending_discovery" as const,
            selectedTools: [],
            covers: p.covers.map((c) => c.capability),
          },
    );
  if (servers.length === 0) return null;
  const parsed = StackManifest.safeParse({
    manifestVersion: 1,
    id: meta.id,
    revision: meta.revision,
    name: meta.name ?? stackName(rec.requirements.objective),
    objective: rec.requirements.objective || undefined,
    servers,
    permissions: { allowWriteTools: false },
    coverage: {
      required: rec.coverage.filter((c) => c.required).map((c) => c.capability),
      optional: rec.coverage.filter((c) => !c.required).map((c) => c.capability),
      uncovered: rec.coverage.filter((c) => !c.coveredBy).map((c) => c.capability),
    },
    evidence: rec.picks.flatMap((p) => p.claims),
    generatedBy: { engine: rec.engine, decomposition: rec.requirements.decomposition.method },
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  });
  return parsed.success ? parsed.data : null;
}
