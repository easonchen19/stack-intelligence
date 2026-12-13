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

export const StackServerSelection = z.object({
  serverId: z.string().min(1),
  /** Pin to a server version; omitted means "latest verified". */
  serverVersion: z.string().min(1).max(100).optional(),
  /** Individual tools selected from this server. Only these are exposed. */
  selectedTools: z.array(z.string().min(1).max(256)).min(1),
  credentialRef: CredentialRef.optional(),
});
export type StackServerSelection = z.infer<typeof StackServerSelection>;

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
    evidence: z.array(EvidenceClaim),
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
