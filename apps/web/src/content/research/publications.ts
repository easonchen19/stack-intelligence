import type { DataClass } from "@stack-intel/contracts";
import { formatDate, formatInt } from "@/lib/format";
import { pct, share } from "./registry-report-schema";
import { registryData } from "./registry-report";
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
  category: "Ecosystem analysis" | "Benchmark" | "Methodology";
  dataClass: DataClass;
  dataset: { json: string; csv: string; observedAt: string };
  related: { label: string; href: string }[];
};

const d = registryData;

export const PUBLICATIONS: readonly Publication[] = [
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
    dataClass: "registry_metadata",
    dataset: {
      json: `/research/${d.id}.json`,
      csv: `/research/${d.id}.csv`,
      observedAt: d.snapshot.observedAt,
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
