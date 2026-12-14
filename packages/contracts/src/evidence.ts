import { z } from "zod";
import { IsoDateTime } from "./primitives";
import { Observation } from "./provenance";

/**
 * How strongly a stack or tool claim is supported. There are deliberately no
 * numeric confidence percentages: claims cite evidence instead.
 */
export const EvidenceLevel = z.enum([
  /** Capability-based composition only. Not tested. */
  "candidate",
  /** Seen in public configurations. */
  "community_observed",
  /** Supported by relevant Optivio Lab controlled experiments. */
  "benchmark_tested",
  /** Supported by qualified external production workload evidence. */
  "production_validated",
]);
export type EvidenceLevel = z.infer<typeof EvidenceLevel>;

export const EVIDENCE_LEVEL_RANK: Readonly<Record<EvidenceLevel, number>> = {
  candidate: 0,
  community_observed: 1,
  benchmark_tested: 2,
  production_validated: 3,
};

export const EvidenceRef = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("capability_mapping"),
    capabilityId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("public_configuration"),
    observation: Observation,
  }),
  z.object({
    kind: z.literal("experiment"),
    experimentId: z.string().min(1),
    /** Aggregate or report id the claim is drawn from. */
    resultId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("production_telemetry"),
    /** Number of distinct qualifying external workspaces. Aggregated, never identifying. */
    workspaceCount: z.number().int().positive(),
    windowStart: IsoDateTime,
    windowEnd: IsoDateTime,
  }),
]);
export type EvidenceRef = z.infer<typeof EvidenceRef>;

const REQUIRED_REF_KIND: Readonly<Record<EvidenceLevel, EvidenceRef["kind"]>> = {
  candidate: "capability_mapping",
  community_observed: "public_configuration",
  benchmark_tested: "experiment",
  production_validated: "production_telemetry",
};

/** A claim is only valid if it cites evidence of the kind its level requires. */
export const EvidenceClaim = z
  .object({
    level: EvidenceLevel,
    statement: z.string().min(1).max(500),
    refs: z.array(EvidenceRef).min(1),
  })
  .superRefine((claim, ctx) => {
    const required = REQUIRED_REF_KIND[claim.level];
    if (!claim.refs.some((ref) => ref.kind === required)) {
      ctx.addIssue({
        code: "custom",
        path: ["refs"],
        message: `A "${claim.level}" claim must cite at least one "${required}" reference`,
      });
    }
  });
export type EvidenceClaim = z.infer<typeof EvidenceClaim>;

/** The strongest level supported by a set of claims; `candidate` if none. */
export function strongestEvidence(claims: readonly Pick<EvidenceClaim, "level">[]): EvidenceLevel {
  return claims.reduce<EvidenceLevel>(
    (best, claim) => (EVIDENCE_LEVEL_RANK[claim.level] > EVIDENCE_LEVEL_RANK[best] ? claim.level : best),
    "candidate",
  );
}
