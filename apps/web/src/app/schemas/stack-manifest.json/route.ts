import { StackManifest } from "@stack-intel/contracts";
import { z } from "zod";

/** JSON Schema (draft 2020-12) for stack manifests, generated from the shared contract. */
export function GET() {
  const schema = z.toJSONSchema(StackManifest, { target: "draft-2020-12", unrepresentable: "any" });
  return Response.json(
    { $id: "stack-intelligence/StackManifest", ...schema },
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
