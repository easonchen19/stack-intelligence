import { z } from "zod";
import { EvidenceClaim } from "./evidence";
import { IsoDateTime, prefixedId } from "./primitives";
import { containsSecretLikeValue } from "./security";

/**
 * Opaque reference to a server-side, encrypted credential. Manifests and any
 * client-visible configuration hold references only, never secret values.
 */
export const CredentialRef = z
  .string()
  .regex(/^cred_[a-z0-9]{12,40}$/, "Credential references must be opaque ids (cred_…), never secret values");
export type CredentialRef = z.infer<typeof CredentialRef>;

/**
 * How a server's tools are chosen.
 * - `explicit`: only `selectedTools` are exposed (the tools were observed).
 * - `pending_discovery`: the server's tools have not been observed yet. Nothing
 *   is exposed until the gateway lists them and the user selects tools.
 */
export const ToolSelection = z.enum(["explicit", "pending_discovery"]);
export type ToolSelection = z.infer<typeof ToolSelection>;

export const StackServerSelection = z
  .object({
    /** Registry name of the server, e.g. "ai.exa/exa". */
    serverId: z.string().min(1).max(200),
    /** Pin to a server version; omitted means "latest verified". */
    serverVersion: z.string().min(1).max(100).optional(),
    toolSelection: ToolSelection.default("explicit"),
    /** Individual tools selected from this server. Only these are exposed. */
    selectedTools: z.array(z.string().min(1).max(256)).max(200).default([]),
    /** Capability slugs this server was chosen to cover. */
    covers: z.array(z.string().min(1).max(64)).max(32).default([]),
    credentialRef: CredentialRef.optional(),
  })
  .superRefine((server, ctx) => {
    if (server.toolSelection === "explicit" && server.selectedTools.length === 0) {
      ctx.addIssue({ code: "custom", path: ["selectedTools"], message: "Select at least one tool" });
    }
    if (server.toolSelection === "pending_discovery" && server.selectedTools.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["selectedTools"],
        message: "Tools can't be selected before they are discovered",
      });
    }
  });
export type StackServerSelection = z.infer<typeof StackServerSelection>;

/** Requested capabilities and what the stack leaves uncovered. */
export const StackCoverage = z.object({
  required: z.array(z.string().min(1).max(64)).max(32),
  optional: z.array(z.string().min(1).max(64)).max(32),
  /** Requested capabilities that no selected server covers. Shown, never hidden. */
  uncovered: z.array(z.string().min(1).max(64)).max(32),
});
export type StackCoverage = z.infer<typeof StackCoverage>;

/** Stable, versioned stack manifest consumed by the builder and the gateway. */
export const StackManifest = z
  .object({
    manifestVersion: z.literal(1),
    id: prefixedId("stk"),
    /** Monotonic revision. Every saved change creates a new revision. */
    revision: z.number().int().positive(),
    name: z.string().min(1).max(120),
    objective: z.string().max(2000).optional(),
    servers: z.array(StackServerSelection).min(1),
    permissions: z.object({
      /** Initial public integrations are read-only by default. */
      allowWriteTools: z.boolean(),
    }),
    coverage: StackCoverage.optional(),
    evidence: z.array(EvidenceClaim),
    /** What produced the stack, e.g. { engine: "rules-v1" }. */
    generatedBy: z.object({ engine: z.string().min(1).max(40), decomposition: z.enum(["rules", "llm"]) }).optional(),
    createdAt: IsoDateTime,
    updatedAt: IsoDateTime,
  })
  .superRefine((manifest, ctx) => {
    const seen = new Set<string>();
    manifest.servers.forEach((server, index) => {
      if (seen.has(server.serverId)) {
        ctx.addIssue({ code: "custom", path: ["servers", index, "serverId"], message: "Duplicate server in manifest" });
      }
      seen.add(server.serverId);
      if (new Set(server.selectedTools).size !== server.selectedTools.length) {
        ctx.addIssue({
          code: "custom",
          path: ["servers", index, "selectedTools"],
          message: "Duplicate tool selection",
        });
      }
    });
    if (containsSecretLikeValue(manifest)) {
      ctx.addIssue({ code: "custom", message: "Manifest appears to contain a secret value" });
    }
  });
export type StackManifest = z.infer<typeof StackManifest>;
