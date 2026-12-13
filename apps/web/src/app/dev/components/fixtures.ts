/**
 * Illustrative fixtures for the internal component preview ONLY.
 * Every name and number here is fictional (data class: synthetic_demo) and
 * must never be imported by product routes. Provider names are deliberately
 * generic so no real company is shown with invented performance.
 */
import type { LatencyRow } from "@/components/charts/latency-distribution";
import type { RankedBarDatum } from "@/components/charts/ranked-bar-chart";
import type { ScatterSeries } from "@/components/charts/scatter-plot";
import type { StackCardProps } from "@/components/catalog/stack-card";
import type { ToolCardProps } from "@/components/catalog/tool-card";

export const successRates: RankedBarDatum[] = [
  { key: "stack-a", label: "Stack A", value: 0.82, ci95: [0.71, 0.9], n: 40 },
  { key: "stack-b", label: "Stack B", value: 0.74, ci95: [0.62, 0.84], n: 40 },
  { key: "stack-c", label: "Stack C", value: 0.61, ci95: [0.48, 0.73], n: 38 },
  { key: "stack-d", label: "Stack D", value: null },
];

export const costQuality: ScatterSeries[] = [
  {
    key: "model-x",
    label: "Model X",
    points: [
      { label: "Stack A", x: 0.031, y: 0.81, n: 20 },
      { label: "Stack B", x: 0.022, y: 0.74, n: 20 },
      { label: "Stack C", x: 0.017, y: 0.63, n: 19 },
    ],
  },
  {
    key: "model-y",
    label: "Model Y",
    points: [
      { label: "Stack A", x: 0.044, y: 0.86, n: 20 },
      { label: "Stack B", x: 0.029, y: 0.77, n: 20 },
      { label: "Stack C", x: 0.021, y: 0.66, n: 19 },
    ],
  },
];

export const latency: LatencyRow[] = [
  { key: "stack-a", label: "Stack A", p25: 2600, p50: 3400, p75: 4600, p95: 6400, n: 40 },
  { key: "stack-b", label: "Stack B", p25: 2100, p50: 2900, p75: 3800, p95: 5200, n: 40 },
  { key: "stack-c", label: "Stack C", p25: 2900, p50: 4100, p75: 5600, p95: 7200, n: 38 },
  { key: "stack-d", label: "Stack D", p25: null, p50: null, p75: null, p95: null },
];

export const toolSelection = {
  order: [
    { key: "search", label: "example_search" },
    { key: "extract", label: "example_extract" },
    { key: "crawl", label: "example_crawl" },
    { key: "none", label: "No tool" },
  ],
  rows: [
    {
      key: "model-x",
      label: "Model X",
      segments: [
        { key: "search", label: "example_search", value: 46 },
        { key: "extract", label: "example_extract", value: 31 },
        { key: "crawl", label: "example_crawl", value: 15 },
        { key: "none", label: "No tool", value: 8 },
      ],
    },
    {
      key: "model-y",
      label: "Model Y",
      segments: [
        { key: "search", label: "example_search", value: 58 },
        { key: "extract", label: "example_extract", value: 22 },
        { key: "crawl", label: "example_crawl", value: 6 },
        { key: "none", label: "No tool", value: 14 },
      ],
    },
  ],
};

export const tools: ToolCardProps[] = [
  {
    name: "example_search",
    description:
      "Searches the public web and returns ranked results with titles, URLs and snippets. Supports recency and domain filters.",
    server: { title: "Example Search", publisherName: "Example Search Co", namespace: "com.example.search" },
    capabilities: ["Web search", "Recency filter"],
    readOnlyHint: true,
    evidence: "community_observed",
    href: "#catalog",
  },
  {
    name: "example_extract",
    description: "Fetches a URL and extracts the main content as clean Markdown, with optional structured fields.",
    server: { title: "Example Extract", publisherName: "Example Extract Ltd", namespace: "io.github.example-extract" },
    capabilities: ["Content extraction"],
    readOnlyHint: true,
    evidence: "candidate",
    href: "#catalog",
  },
];

export const stacks: StackCardProps[] = [
  {
    name: "Company research (example)",
    objective: "Research companies, extract product pricing and keep a dated history.",
    tools: [
      { name: "example_search", provider: "Example Search Co", role: "Discovery" },
      { name: "example_extract", provider: "Example Extract Ltd", role: "Extraction" },
      { name: "query", provider: "Example Postgres", role: "Storage" },
    ],
    coverage: { covered: 3, required: 3 },
    evidence: "benchmark_tested",
    href: "#catalog",
  },
  {
    name: "Competitor monitoring (example)",
    objective: "Track competitor pricing pages and flag changes week over week.",
    tools: [
      { name: "example_crawl", provider: "Example Crawl Inc", role: "Crawling" },
      { name: "example_extract", provider: "Example Extract Ltd", role: "Extraction" },
    ],
    coverage: { covered: 2, required: 3 },
    evidence: "candidate",
    href: "#catalog",
  },
];

export const manifestExample = `{
  "manifestVersion": 1,
  "id": "stk_example0001",
  "revision": 3,
  "name": "Company research (example)",
  "servers": [
    { "serverId": "srv_example_search", "selectedTools": ["example_search"], "credentialRef": "cred_examplekey001" },
    { "serverId": "srv_example_extract", "selectedTools": ["example_extract"] }
  ],
  "permissions": { "allowWriteTools": false }
}`;
