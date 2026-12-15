import { z } from "zod";
import raw from "./data/agent-tool-discovery-2026-12.json";

/**
 * "How AI agents discover and select tools" (technical note v1.0, 2026-12-15):
 * an offline BM25 retrieval study over a historical AutomateLab MCP tool
 * catalog export. The aggregate tables are exactly those in the published PDF
 * (public/research/agent-tool-discovery-2026-12.pdf); no tool or model was run.
 */
const Row = z.object({
  k: z.number().int().positive(),
  targetsFound: z.number().int().nonnegative(),
  medianDefinitionTokens: z.number().positive(),
});

export const ToolDiscoveryData = z
  .object({
    id: z.string(),
    title: z.string(),
    version: z.string(),
    publishedOn: z.string(),
    source: z.object({ name: z.string(), url: z.url() }),
    inventory: z.object({
      toolDefinitions: z.number().int(),
      packageNames: z.number().int(),
      serializedDefinitionTokens: z.number().int(),
      tokenizer: z.string(),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
    }),
    design: z.object({
      tasks: z.number().int().positive(),
      configurations: z.number().int().positive(),
      shortlistSizes: z.array(z.number().int().positive()),
      rankings: z.number().int(),
      observations: z.number().int(),
      pilotObservations: z.number().int(),
      retriever: z.object({ method: z.literal("BM25"), k1: z.number(), b: z.number() }),
    }),
    sweep: z.object({ configuration: z.string(), rows: z.array(Row) }),
    metadata: z.object({
      k: z.number().int(),
      rows: z.array(z.object({ key: z.string(), label: z.string(), targetsFound: z.number().int().nonnegative() })),
    }),
  })
  .superRefine((d, ctx) => {
    const { tasks, configurations, shortlistSizes } = d.design;
    if (d.design.rankings !== tasks * configurations)
      ctx.addIssue({ code: "custom", message: "rankings ≠ tasks × configurations" });
    if (d.design.observations !== tasks * configurations * shortlistSizes.length)
      ctx.addIssue({ code: "custom", message: "observations ≠ rankings × shortlist sizes" });
    if (d.sweep.rows.map((r) => r.k).join() !== shortlistSizes.join())
      ctx.addIssue({ code: "custom", message: "sweep rows don't match the shortlist sizes" });
    for (const r of [...d.sweep.rows, ...d.metadata.rows])
      if (r.targetsFound > tasks) ctx.addIssue({ code: "custom", message: "more targets found than tasks" });
    const atK = d.sweep.rows.find((r) => r.k === d.metadata.k);
    const same = d.metadata.rows.find((r) => r.key === d.sweep.configuration);
    if (!atK || !same || atK.targetsFound !== same.targetsFound)
      ctx.addIssue({ code: "custom", message: "the sweep and the metadata table disagree at the shared K" });
  });
export type ToolDiscoveryData = z.infer<typeof ToolDiscoveryData>;

export const toolDiscovery: ToolDiscoveryData = ToolDiscoveryData.parse(raw);

/** Hit rate as the PDF prints it: one decimal place. */
export const hitRate = (found: number, tasks = toolDiscovery.design.tasks) =>
  `${(Math.round((found / tasks) * 1000) / 10).toFixed(1)}%`;

export const sweepAt = (k: number) => {
  const row = toolDiscovery.sweep.rows.find((r) => r.k === k);
  if (!row) throw new Error(`no sweep row for K = ${k}`);
  return row;
};

/** Percentage increase in median definition tokens from K = a to K = b, one decimal place. */
export const tokenIncrease = (a: number, b: number) =>
  `${(Math.round((sweepAt(b).medianDefinitionTokens / sweepAt(a).medianDefinitionTokens - 1) * 1000) / 10).toFixed(1)}%`;

export const formatTokens = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 1, maximumFractionDigits: 1 });

const csvCell = (v: string | number) =>
  typeof v === "string" && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v);

/** The public CSV download: one row per figure (section,key,label,metric,value). */
export function toolDiscoveryCsv(d: ToolDiscoveryData = toolDiscovery): string {
  const rows: (string | number)[][] = [["section", "key", "label", "metric", "value"]];
  const inv = d.inventory;
  rows.push(["inventory", "tool_definitions", "Tool definitions", "count", inv.toolDefinitions]);
  rows.push(["inventory", "package_names", "Package names", "count", inv.packageNames]);
  rows.push([
    "inventory",
    "serialized_definition_tokens",
    `Serialized definition tokens (${inv.tokenizer})`,
    "count",
    inv.serializedDefinitionTokens,
  ]);
  rows.push(["design", "tasks", "Known-target tasks", "count", d.design.tasks]);
  rows.push(["design", "observations", "Sweep observations", "count", d.design.observations]);
  for (const r of d.sweep.rows) {
    const key = `k${r.k}`;
    const label = `K = ${r.k}`;
    rows.push(["shortlist_sweep", key, label, "targets_found", r.targetsFound]);
    rows.push([
      "shortlist_sweep",
      key,
      label,
      "hit_rate",
      Math.round((r.targetsFound / d.design.tasks) * 10000) / 10000,
    ]);
    rows.push(["shortlist_sweep", key, label, "median_definition_tokens", r.medianDefinitionTokens]);
  }
  for (const r of d.metadata.rows) {
    rows.push(["indexed_fields", r.key, r.label, `targets_found_at_${d.metadata.k}`, r.targetsFound]);
    rows.push([
      "indexed_fields",
      r.key,
      r.label,
      `hit_rate_at_${d.metadata.k}`,
      Math.round((r.targetsFound / d.design.tasks) * 10000) / 10000,
    ]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}
