/**
 * Homepage content. Every item here is either a statement about our own
 * product and research design (which we control) or is derived from a
 * source-attributed snapshot. Nothing here is a measurement.
 */
import type { EvidenceLevel } from "@stack-intel/contracts";
import { RegistrySnapshot } from "./registry-snapshot-schema";
import snapshotJson from "./registry-snapshot.json";

/** Validated at import: an invalid snapshot fails the build instead of rendering. */
export const registrySnapshot = RegistrySnapshot.parse(snapshotJson);

export type ExampleTask = { id: string; label: string; intent: string };

export const EXAMPLE_TASKS: readonly ExampleTask[] = [
  {
    id: "deep-research",
    label: "Deep research",
    intent:
      "An agent that researches a question across many sources, reads the most relevant pages and writes a cited report.",
  },
  {
    id: "company-intelligence",
    label: "Company intelligence",
    intent: "An agent that researches companies, extracts product pricing and tracks competitor changes over time.",
  },
  {
    id: "software-engineering",
    label: "Software engineering",
    intent: "A coding agent that searches documentation, reads repositories and proposes pull requests.",
  },
  {
    id: "academic-research",
    label: "Academic research",
    intent: "An agent that finds papers on a topic, extracts methods and results, and keeps track of citations.",
  },
  {
    id: "web-data-extraction",
    label: "Web data extraction",
    intent: "An agent that crawls a set of websites and extracts structured data into a table.",
  },
];

export function findExample(id: string | undefined): ExampleTask | undefined {
  return EXAMPLE_TASKS.find((t) => t.id === id);
}

/**
 * Capability blueprints: what an agent needs for a job, before any vendor is
 * chosen. Capability-level only (evidence: candidate). Tool matches come from
 * the catalog once it is live.
 */
export type Blueprint = {
  exampleId: string;
  required: string[];
  optional: string[];
  /** Work the agent's own model can do without an external tool. */
  agentHandles: string;
  /** Capabilities that write to external systems; off by default. */
  writes?: string[];
  evidence: EvidenceLevel;
};

export const BLUEPRINTS: readonly Blueprint[] = [
  {
    exampleId: "deep-research",
    required: ["Web search", "Content extraction"],
    optional: ["Academic search", "Citation management"],
    agentHandles: "Synthesis and report writing",
    evidence: "candidate",
  },
  {
    exampleId: "company-intelligence",
    required: ["Web search", "Content extraction", "Structured storage"],
    optional: ["Change monitoring", "Company data"],
    agentHandles: "Comparison and summaries",
    evidence: "candidate",
  },
  {
    exampleId: "software-engineering",
    required: ["Repository access", "Documentation search", "Code search"],
    optional: ["Issue tracking", "CI status"],
    agentHandles: "Planning and code changes",
    writes: ["Pull requests"],
    evidence: "candidate",
  },
  {
    exampleId: "academic-research",
    required: ["Academic search", "Full-text retrieval"],
    optional: ["Citation management", "Reference storage"],
    agentHandles: "Method and result extraction",
    evidence: "candidate",
  },
  {
    exampleId: "web-data-extraction",
    required: ["Web crawling", "Structured extraction"],
    optional: ["Browser automation", "Structured storage"],
    agentHandles: "Schema design and cleanup",
    evidence: "candidate",
  },
];

/** Our first planned Optivio Lab study. Design only: no runs have been executed. */
export const PILOT_STUDY = {
  id: "web-research-pilot",
  version: "0.1",
  title: "Web research and company intelligence",
  status: "in_preparation" as const,
  design: { tasks: 10, stacks: 3, models: 2, trials: 1 },
  stacks: [
    { id: "A", providers: ["Tavily"] },
    { id: "B", providers: ["Exa", "Firecrawl"] },
    { id: "C", providers: ["Brave Search", "Firecrawl"] },
  ],
  measures: [
    "Task completion",
    "Output quality against a versioned rubric",
    "P50 and P95 latency",
    "Cost per successful task",
    "Tool-call errors, timeouts and retries",
  ],
  /** Short labels for compact panels; same measures as above. */
  measureTags: ["Completion", "Quality", "P50/P95 latency", "Cost per success", "Errors & retries"],
};

export function pilotRuns(design = PILOT_STUDY.design): number {
  return design.tasks * design.stacks * design.models * design.trials;
}

/** Research publications live in src/content/research; the homepage shows the latest. */
export { PUBLICATIONS, type Publication } from "./research/publications";
