import { z } from "zod";
import { HttpsUrl, IsoDateTime } from "./primitives";

/**
 * The five classes of data the product must always distinguish.
 * See AGENTS.md → "Data integrity".
 */
export const DataClass = z.enum([
  /** Public registry metadata, e.g. the Official MCP Registry. */
  "registry_metadata",
  /** Observed public configurations, provider docs, authorized tools/list discovery. */
  "observed_public_config",
  /** Results produced by Optivio Lab controlled experiments. */
  "controlled_experiment",
  /** Telemetry from qualified external gateway workloads. */
  "external_production_telemetry",
  /** Synthetic demonstration or test data. Never publishable as research. */
  "synthetic_demo",
]);
export type DataClass = z.infer<typeof DataClass>;

/** Concrete origin of an observation. Each kind maps to exactly one DataClass. */
export const SourceKind = z.enum([
  "official_mcp_registry",
  "automatelab_catalog",
  "public_configuration",
  "provider_documentation",
  "tools_list_discovery",
  "stack_lab",
  "gateway_telemetry",
  "test_fixture",
]);
export type SourceKind = z.infer<typeof SourceKind>;

export const SOURCE_KIND_DATA_CLASS: Readonly<Record<SourceKind, DataClass>> = {
  official_mcp_registry: "registry_metadata",
  automatelab_catalog: "registry_metadata",
  public_configuration: "observed_public_config",
  provider_documentation: "observed_public_config",
  tools_list_discovery: "observed_public_config",
  stack_lab: "controlled_experiment",
  gateway_telemetry: "external_production_telemetry",
  test_fixture: "synthetic_demo",
};

/** A single, dated, attributable observation of a fact. */
export const Observation = z.object({
  sourceKind: SourceKind,
  /** Where the fact was observed. Must be HTTPS. */
  sourceUrl: HttpsUrl,
  observedAt: IsoDateTime,
  /** Version of the source record or document, when the source exposes one. */
  sourceVersion: z.string().min(1).max(100).optional(),
  /** SPDX identifier or license name of the source content, when known. */
  license: z.string().min(1).max(100).optional(),
  /** Hash of the raw source payload, for reproducibility. */
  contentHash: z
    .string()
    .regex(/^sha256:[a-f0-9]{64}$/)
    .optional(),
});
export type Observation = z.infer<typeof Observation>;

/** Every public record carries at least one observation. */
export const Provenance = z.array(Observation).min(1);
export type Provenance = z.infer<typeof Provenance>;

export function dataClassOf(observation: Pick<Observation, "sourceKind">): DataClass {
  return SOURCE_KIND_DATA_CLASS[observation.sourceKind];
}

/**
 * A record may appear on public production pages only if none of its
 * observations are synthetic. Mixed provenance is treated as synthetic.
 */
export function isPublishable(provenance: readonly Pick<Observation, "sourceKind">[]): boolean {
  return provenance.length > 0 && provenance.every((obs) => dataClassOf(obs) !== "synthetic_demo");
}
