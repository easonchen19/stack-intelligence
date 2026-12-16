import type { DataClass } from "@stack-intel/contracts";
import { formatDate, formatInt } from "@/lib/format";
import { pct, share } from "./registry-report-schema";
import { registryData } from "./registry-report";
import { hitRate, sweepAt, tokenIncrease, toolDiscovery } from "./tool-discovery-report";
import { capabilityIntelligence, pct1, retrievalRow } from "./capability-intelligence-report";
import { costOf, strategy, times, toolExposureCost, usd } from "./tool-exposure-cost-report";
import { e08, e10, pct0, toolSelection } from "./tool-selection-report";
import { site } from "@/lib/site";

/**
 * Published research. Only real, reproducible work belongs here: every entry
 * has a dataset or experiment behind it. Ordered newest first.
 */
export type Publication = {
  slug: string;
  title: string;
  /** One or two sentences for cards and social previews. */
  summary: string;
  abstract: string;
  author: string;
  publishedAt: string;
  updatedAt: string;
  category: "Ecosystem analysis" | "Benchmark" | "Methodology" | "Technical note";
  /** Which report body renders it (src/app/research/[slug]/page.tsx). */
  body: "registry" | "tool-discovery" | "capability-intelligence" | "tool-exposure-cost" | "tool-selection";
  dataClass: DataClass;
  dataset: {
    json: string;
    csv: string;
    /** The report as published, when it was written as a document. */
    pdf?: string;
    /** A static interactive dashboard with the same data. */
    dashboard?: string;
    /** Where the code that produced the data is published. */
    code?: string;
    /** When the source data was observed; omitted when the source doesn't state it. */
    observedAt?: string;
    /** Short source name for page and image footers. */
    source: string;
    /** One sentence for the dataset's structured data. */
    description: string;
  };
  related: { label: string; href: string }[];
};

const d = registryData;
const t = toolDiscovery;
const c = capabilityIntelligence;
const cBest = c.retrieval.k10[0]!;
const cBestCatalog = retrievalRow(c.retrieval.catalog.k10, cBest.method);
const x = toolExposureCost;
const xAll = strategy("all_220");
const xOwn = strategy("task_enabled");
const xTop10 = strategy("top_10");
const xOpus = x.models.find((m) => m.id === "claude-opus-5-5")!;
const sel = toolSelection;
const selShortlists = ["bm25_k5", "bm25_k10", "capability_k5", "capability_k10"].map((id) => e10(id).correct.value);

export const PUBLICATIONS: readonly Publication[] = [
  {
    slug: "how-an-ai-agent-chooses-between-look-alike-tools",
    title: "How an AI agent chooses between look-alike tools",
    summary:
      `Shown 5 tools, ${sel.run.modelLabel} picked the expected one first in ${pct0(e08(5, "unrelated").correct.value)} ` +
      `of tasks when the others were unrelated, and in ${pct0(e08(5, "similar").correct.value)} when they were ` +
      `look-alikes. Search shortlists matched ${pct0(Math.min(...selShortlists))}–${pct0(Math.max(...selShortlists))} ` +
      `of tasks, against ${pct0(e10("full_enabled").correct.value)} for each task's own tools.`,
    abstract:
      `A measured study of the first tool call an AI agent makes. For ${sel.design.tasks} held-out MCP-Atlas tasks we ` +
      `asked ${sel.run.modelLabel} for the first tool call under 24 conditions: lists of 5 to 50 tools padded with ` +
      `look-alike or unrelated tools, four changes to how the expected tool is described, and eight ways of choosing ` +
      `which tools to show. ${formatInt(sel.run.requests)} responses were scored against each task's reference ` +
      `solution, with paired tests corrected for multiple comparisons, and priced from the token usage each response ` +
      `reported. No tool was run: this measures which tool the model chooses, not whether the task succeeds.`,
    author: `${site.name} Research`,
    publishedAt: "2026-12-16T21:00:00.000Z",
    updatedAt: "2026-12-16T21:00:00.000Z",
    category: "Technical note",
    body: "tool-selection",
    dataClass: "controlled_experiment",
    dataset: {
      json: `/research/${sel.id}.json`,
      csv: `/research/${sel.id}.csv`,
      code: sel.repository,
      observedAt: sel.run.completedAt,
      source: `MCP-Atlas tasks, ${sel.run.modelLabel} responses`,
      description:
        "Aggregate results of controlled tool-selection experiments: first-tool-call accuracy, token usage and cost by condition over held-out MCP-Atlas tasks.",
    },
    related: [
      {
        label: "What it costs to show an AI agent its tools",
        href: "/research/what-it-costs-to-show-an-agent-its-tools",
      },
      {
        label: "What AI agents need, what exists, and how they find it",
        href: "/research/agent-capability-intelligence-supply-demand-discovery",
      },
      { label: "Find a stack", href: "/builder" },
      { label: "How we work", href: "/methodology" },
    ],
  },
  {
    slug: "what-it-costs-to-show-an-agent-its-tools",
    title: "What it costs to show an AI agent its tools",
    summary:
      `Showing an agent all ${x.exposure.inventoryTools} MCP-Atlas tools costs ${times(xAll.ratioToTaskEnabled)} the ` +
      `definition tokens of showing only each task's own tools, ${usd(costOf(xAll, xOpus.id))} against ` +
      `${usd(costOf(xOwn, xOpus.id))} per 1,000 tasks at ${xOpus.label} list prices. Cheaper shortlists include ` +
      `${pct1(xTop10.recall)} of the tools a task needs.`,
    abstract:
      `A modelled cost of exposing MCP tool definitions to a model, and a map of where capabilities overlap. For ` +
      `${formatInt(x.exposure.tasks)} held-out MCP-Atlas tasks we counted the definition tokens each request would carry ` +
      `under five exposure strategies, multiplied by each task's model turns, and priced them at Anthropic list input ` +
      `prices. We then compared cost with how many of each task's reference tools each strategy includes, and counted ` +
      `providers, shared definitions and candidate alternatives for the capabilities those tasks need. No model was ` +
      `called: the costs are token counts times prices. The first measured run is reported in a separate note.`,
    author: `${site.name} Research`,
    publishedAt: "2026-12-16T18:00:00.000Z",
    updatedAt: "2026-12-16T21:00:00.000Z",
    category: "Technical note",
    body: "tool-exposure-cost",
    dataClass: "controlled_experiment",
    dataset: {
      json: `/research/${x.id}.json`,
      csv: `/research/${x.id}.csv`,
      code: x.repository,
      source: "MCP-Atlas and public MCP tool catalogs",
      description:
        "Aggregate tables from a modelled analysis of tool-definition cost by exposure strategy, and of capability overlap, over MCP-Atlas tasks.",
    },
    related: [
      {
        label: "What AI agents need, what exists, and how they find it",
        href: "/research/agent-capability-intelligence-supply-demand-discovery",
      },
      { label: "How AI agents discover and select tools", href: "/research/how-ai-agents-discover-and-select-tools" },
      { label: "Find a stack", href: "/builder" },
      { label: "How we work", href: "/methodology" },
    ],
  },
  {
    slug: "agent-capability-intelligence-supply-demand-discovery",
    title: "What AI agents need, what exists, and how they find it",
    summary:
      `The median MCP-Atlas task uses ${c.demand.medianUniqueReferenceTools} of ${c.demand.medianEnabledTools} enabled tools, ` +
      `and the best retriever puts ${pct1(cBest.recall)} of the right tools in its top 10, falling to ` +
      `${pct1(cBestCatalog.recall)} across ${formatInt(c.retrieval.catalog.definitions)} catalog definitions.`,
    abstract:
      `An offline study of the supply of MCP tools, the demand for them from realistic agent tasks, and the retrieval ` +
      `step between the two. We collected ${c.sources.filter((x) => x.status === "collected").length} public datasets ` +
      `at pinned revisions, resolved ${formatInt(c.supply.observedToolRecords)} observed tool records to ` +
      `${formatInt(c.supply.toolIdentities)} tool identities, mapped the ${formatInt(c.demand.tasks)} tasks of Scale AI's ` +
      `MCP-Atlas to that supply, and benchmarked ten retrieval methods with pre-registered hypotheses on held-out tasks. ` +
      `No tool or model was run: this measures what exists, what tasks call for and what retrieval surfaces, not how ` +
      `well a model selects.`,
    author: `${site.name} Research`,
    publishedAt: "2026-12-16T12:00:00.000Z",
    updatedAt: "2026-12-16T21:00:00.000Z",
    category: "Ecosystem analysis",
    body: "capability-intelligence",
    dataClass: "controlled_experiment",
    dataset: {
      json: `/research/${c.id}.json`,
      csv: `/research/${c.id}.csv`,
      dashboard: `/research/${c.id}-dashboard.html`,
      code: c.repository,
      source: "MCP-Atlas and public MCP tool catalogs",
      description:
        "Aggregate tables from an offline study of MCP tool supply, MCP-Atlas task demand and tool retrieval.",
    },
    related: [
      { label: "How AI agents discover and select tools", href: "/research/how-ai-agents-discover-and-select-tools" },
      { label: "Find a stack", href: "/builder" },
      { label: "Explore MCP tools", href: "/explore" },
      { label: "How we work", href: "/methodology" },
    ],
  },
  {
    slug: "how-ai-agents-discover-and-select-tools",
    title: "How AI agents discover and select tools",
    summary:
      `A retrieval benchmark across ${formatInt(t.inventory.toolDefinitions)} MCP tool definitions: doubling a BM25 ` +
      `shortlist from 10 to 20 added ${tokenIncrease(10, 20)} more definition tokens and no additional intended targets.`,
    abstract:
      `An offline study of the stage between a user's intent and a tool call: retrieval. Over ` +
      `${formatInt(t.inventory.toolDefinitions)} tool definitions from ${formatInt(t.inventory.packageNames)} packages in a ` +
      `historical AutomateLab MCP catalog export, we ranked tools for ${t.design.tasks} known-target tasks with BM25 and ` +
      `measured how often the intended tool made the shortlist and how many definition tokens that shortlist costs. ` +
      `At K = 10 and K = 20 the hit rate was ${hitRate(sweepAt(20).targetsFound)}; the token footprint nearly doubled. ` +
      `No tool or model was invoked: this measures retrieval, not agent selection, latency or cost.`,
    author: `${site.name} Research`,
    publishedAt: "2026-12-15T12:00:00.000Z",
    updatedAt: "2026-12-15T12:00:00.000Z",
    category: "Technical note",
    body: "tool-discovery",
    dataClass: "controlled_experiment",
    dataset: {
      json: `/research/${t.id}.json`,
      csv: `/research/${t.id}.csv`,
      pdf: `/research/${t.id}.pdf`,
      source: "AutomateLab MCP tool catalog (historical export)",
      description: "Aggregate tables from an offline BM25 retrieval study over a public MCP tool catalog export.",
    },
    related: [
      { label: "Explore MCP tools", href: "/explore" },
      { label: "Find a stack", href: "/builder" },
      { label: "For MCP publishers", href: "/publishers" },
      { label: "How we work", href: "/methodology" },
    ],
  },
  {
    slug: "state-of-the-mcp-registry-december-2026",
    title: "The state of the Official MCP Registry, December 2026",
    summary:
      `${formatInt(d.totals.active)} active servers from ${formatInt(d.totals.namespaces)} publishers: ` +
      `${pct(share(d.access.remote, d.totals.active))} are hosted, most publishers list one server, ` +
      `and a familiar name says little about who published an entry.`,
    abstract:
      `We analysed every active entry in the Official MCP Registry as of ${formatDate(d.snapshot.observedAt)}: ` +
      `${formatInt(d.totals.active)} servers from ${formatInt(d.totals.namespaces)} namespaces. We describe how servers are ` +
      `offered (hosted or local, transports, package ecosystems), who publishes them, how brand names relate to provenance, ` +
      `where hosted servers run and how quickly entries change. The analysis uses registry metadata only: it reports what ` +
      `publishers declare, not whether their servers work.`,
    author: `${site.name} Research`,
    publishedAt: "2026-12-14T12:00:00.000Z",
    updatedAt: "2026-12-14T12:00:00.000Z",
    category: "Ecosystem analysis",
    body: "registry",
    dataClass: "registry_metadata",
    dataset: {
      json: `/research/${d.id}.json`,
      csv: `/research/${d.id}.csv`,
      observedAt: d.snapshot.observedAt,
      source: "Official MCP Registry",
      description: "Counts derived from Official MCP Registry metadata.",
    },
    related: [
      { label: "Explore the catalog", href: "/explore" },
      { label: "Browse capabilities", href: "/capabilities" },
      { label: "Find a stack", href: "/builder" },
      { label: "How we work", href: "/methodology" },
    ],
  },
];

export function getPublication(slug: string): Publication | undefined {
  return PUBLICATIONS.find((p) => p.slug === slug);
}
