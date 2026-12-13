/**
 * Exports zod contracts as JSON Schema (draft 2020-12) for non-TypeScript
 * services (FastAPI gateway, Stack Lab). zod is the single source of truth.
 *
 * Refinements (cross-field rules) cannot be expressed in JSON Schema; Python
 * services must re-implement them and are covered by their own tests.
 *
 *   pnpm --filter @stack-intel/contracts build      # write
 *   pnpm --filter @stack-intel/contracts schemas:check  # verify up to date
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import * as contracts from "../src/index";

const EXPORTED: Record<string, z.ZodType> = {
  Observation: contracts.Observation,
  Metric: contracts.Metric,
  EvidenceClaim: contracts.EvidenceClaim,
  Publisher: contracts.Publisher,
  McpServer: contracts.McpServer,
  ServerVersion: contracts.ServerVersion,
  McpTool: contracts.McpTool,
  Capability: contracts.Capability,
  ToolRelationship: contracts.ToolRelationship,
  StackManifest: contracts.StackManifest,
  RunRecord: contracts.RunRecord,
  BenchmarkAggregate: contracts.BenchmarkAggregate,
  TaskOutcomeReport: contracts.TaskOutcomeReport,
  GrowthEvent: contracts.GrowthEvent,
  EarlyAccessSignup: contracts.EarlyAccessSignup,
  PublisherInquiry: contracts.PublisherInquiry,
};

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "json-schema");
const check = process.argv.includes("--check");
const stale: string[] = [];

mkdirSync(outDir, { recursive: true });
for (const [name, schema] of Object.entries(EXPORTED)) {
  const json = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" });
  const body = `${JSON.stringify({ $id: `stack-intelligence/${name}`, ...json }, null, 2)}\n`;
  const file = join(outDir, `${name}.schema.json`);
  if (check) {
    if (!existsSync(file) || readFileSync(file, "utf8") !== body) stale.push(name);
  } else {
    writeFileSync(file, body);
  }
}

if (check && stale.length > 0) {
  console.error(`JSON Schemas out of date: ${stale.join(", ")}. Run the contracts build.`);
  process.exit(1);
}
console.log(check ? "JSON Schemas up to date." : `Wrote ${Object.keys(EXPORTED).length} schemas to ${outDir}`);
