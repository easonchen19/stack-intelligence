import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { StackCard } from "@/components/catalog/stack-card";
import { ToolCard } from "@/components/catalog/tool-card";
import { ProviderIdentity } from "@/components/catalog/provider-identity";
import { ChartFrame, ChartLegend } from "@/components/charts/chart-frame";
import { LatencyDistribution } from "@/components/charts/latency-distribution";
import { RankedBarChart } from "@/components/charts/ranked-bar-chart";
import { ScatterPlot } from "@/components/charts/scatter-plot";
import { SegmentedBars } from "@/components/charts/segmented-bar";
import { seriesColor } from "@/components/charts/series";
import { CodeBlock, CommandLine } from "@/components/code/code-block";
import { MetricValue, SampleSize, StatTile } from "@/components/data/metric";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import { EvidenceBadge, EvidenceLegend } from "@/components/evidence/evidence-badge";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader } from "@/components/layout/page-header";
import { SiteHeader } from "@/components/layout/site-header";
import { EmptyState, ErrorState, LoadingState, Notice, UnavailableState } from "@/components/states/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger, DrawerContent } from "@/components/ui/dialog";
import { FilterChip } from "@/components/ui/filter-chip";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TBody, TD, TH, THead, TR, SortableTH } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
import { costQuality, latency, manifestExample, stacks, successRates, toolSelection, tools } from "./fixtures";

export const metadata: Metadata = {
  title: "Component preview",
  robots: { index: false, follow: false },
};

const SECTIONS = [
  ["foundations", "Foundations"],
  ["actions", "Actions & labels"],
  ["evidence", "Evidence & provenance"],
  ["forms", "Forms & filters"],
  ["navigation", "Navigation"],
  ["data", "Data & metrics"],
  ["catalog", "Catalog"],
  ["overlays", "Overlays"],
  ["states", "States"],
  ["code", "Code"],
  ["charts", "Charts"],
] as const;

const SWATCHES = [
  "canvas",
  "canvas-2",
  "surface",
  "surface-2",
  "border",
  "border-strong",
  "text",
  "text-muted",
  "text-subtle",
  "accent",
  "accent-text",
  "positive",
  "warning",
  "danger",
  "info",
];

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 border-b border-border py-12 first:pt-0">
      <h2 id={`${id}-h`} className="mb-6 text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <div className="flex flex-col gap-8">{children}</div>
    </section>
  );
}

function Demo({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="eyebrow mb-3 text-text-subtle">{label}</p>
      {children}
    </div>
  );
}

async function FilterDemo({ searchParams }: { searchParams: PageProps<"/dev/components">["searchParams"] }) {
  const params = await searchParams;
  const active = new Set(
    String(params.transport ?? "")
      .split(",")
      .filter(Boolean),
  );
  const toggle = (value: string) => {
    const next = new Set(active);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    const qs = [...next].join(",");
    return `/dev/components${qs ? `?transport=${qs}` : ""}#forms`;
  };
  return (
    <div className="flex flex-wrap gap-2">
      <FilterChip href={toggle("remote")} selected={active.has("remote")} count={412}>
        Remote
      </FilterChip>
      <FilterChip href={toggle("stdio")} selected={active.has("stdio")} count={1890}>
        Local (stdio)
      </FilterChip>
      <FilterChip href={toggle("no-auth")} selected={active.has("no-auth")} count={233}>
        No auth required
      </FilterChip>
    </div>
  );
}

export default function ComponentPreviewPage({ searchParams }: PageProps<"/dev/components">) {
  return (
    <>
      <PageHeader
        eyebrow="Internal · visual QA"
        title="Component preview"
        description="Every Stack Intelligence component in one place, for design and accessibility review in both themes. This page is not linked from the product and is not indexed."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Internal" }, { label: "Component preview" }]}
      />
      <div className="container-page grid gap-10 py-10 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="Sections" className="hidden lg:block">
          <ul className="sticky top-20 flex flex-col gap-1 text-sm">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded-sm py-1 text-text-muted hover:text-text">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          <Notice tone="warning" title="Illustrative fixture data" className="mb-10">
            Names and numbers on this page are fictional and exist only to exercise the components. They are not
            measurements of any real tool, provider or model.
          </Notice>

          <Block id="foundations" title="Foundations">
            <Demo label="Theme tokens">
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {SWATCHES.map((name) => (
                  <li key={name} className="overflow-hidden rounded-md border border-border">
                    <span className="block h-10" style={{ background: `var(--${name})` }} />
                    <span className="block bg-surface px-2 py-1.5 font-mono text-2xs text-text-muted">--{name}</span>
                  </li>
                ))}
              </ul>
            </Demo>
            <Demo label="Chart series (fixed order, validated per theme)">
              <ul className="flex flex-wrap gap-2">
                {Array.from({ length: 8 }, (_, i) => (
                  <li
                    key={i}
                    className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5"
                  >
                    <span aria-hidden className="size-3 rounded-[3px]" style={{ background: seriesColor(i) }} />
                    <span className="font-mono text-2xs text-text-muted">series-{i + 1}</span>
                  </li>
                ))}
              </ul>
            </Demo>
            <Demo label="Typography">
              <div className="flex flex-col gap-4">
                <p className="text-5xl font-semibold tracking-tight">Better tools.</p>
                <p className="text-3xl font-semibold tracking-tight">Page title, 30px semibold</p>
                <p className="text-xl font-semibold tracking-tight">Section title, 20px semibold</p>
                <p className="max-w-2xl text-base leading-relaxed text-text-muted">
                  Body copy in Geist Sans at 16px with relaxed leading. Secondary text uses the muted token and keeps AA
                  contrast on every surface in both themes.
                </p>
                <p className="font-mono text-sm">tools/list · stk_example0001 · P95 6.4s</p>
                <p className="eyebrow text-accent-text">Eyebrow · mono uppercase</p>
              </div>
            </Demo>
          </Block>

          <Block id="actions" title="Actions & labels">
            <Demo label="Buttons">
              <div className="flex flex-wrap items-center gap-3">
                <Button>Find my stack</Button>
                <Button variant="secondary">Compare</Button>
                <Button variant="ghost">Cancel</Button>
                <Button variant="link">View methodology</Button>
                <Button disabled>Disabled</Button>
                <Button asChild variant="secondary">
                  <Link href="#actions">
                    Link styled as button <ArrowRight aria-hidden />
                  </Link>
                </Button>
                <Button size="sm" variant="secondary">
                  <Plus aria-hidden /> Add to stack
                </Button>
                <Button size="lg">Large primary</Button>
              </div>
            </Demo>
            <Demo label="Badges">
              <div className="flex flex-wrap gap-2">
                <Badge>Web search</Badge>
                <Badge tone="accent">New</Badge>
                <Badge tone="positive">Passing</Badge>
                <Badge tone="warning">Partial</Badge>
                <Badge tone="danger">Failed</Badge>
                <Badge tone="info">Streamable HTTP</Badge>
                <Badge tone="outline">v1.2.0</Badge>
              </div>
            </Demo>
          </Block>

          <Block id="evidence" title="Evidence & provenance">
            <Demo label="Evidence levels">
              <div className="flex flex-wrap gap-2">
                <EvidenceBadge level="candidate" />
                <EvidenceBadge level="community_observed" />
                <EvidenceBadge level="benchmark_tested" />
                <EvidenceBadge level="production_validated" />
              </div>
            </Demo>
            <Demo label="Evidence legend">
              <EvidenceLegend />
            </Demo>
            <Demo label="Data classes">
              <div className="flex flex-wrap gap-2">
                <DataClassBadge dataClass="registry_metadata" />
                <DataClassBadge dataClass="observed_public_config" />
                <DataClassBadge dataClass="controlled_experiment" />
                <DataClassBadge dataClass="external_production_telemetry" />
                <DataClassBadge dataClass="synthetic_demo" />
              </div>
            </Demo>
          </Block>

          <Block id="forms" title="Forms & filters">
            <div className="grid gap-6 md:grid-cols-2">
              <Field id="demo-email" label="Work email" hint="We only use this to send research updates you opt into.">
                <Input type="email" placeholder="you@company.com" autoComplete="email" />
              </Field>
              <Field id="demo-url" label="MCP server URL" error="Enter an https:// URL.">
                <Input type="url" defaultValue="http://example.com/mcp" />
              </Field>
              <Field id="demo-role" label="Role" optional>
                <Select defaultValue="">
                  <option value="" disabled>
                    Select a role
                  </option>
                  <option>Agent builder</option>
                  <option>AI engineer</option>
                  <option>MCP publisher</option>
                </Select>
              </Field>
              <Field id="demo-usecase" label="What are you building?" optional>
                <Textarea placeholder="An agent that researches companies and tracks competitor pricing…" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox defaultChecked /> Send me benchmark updates
            </label>
            <Demo label="Search">
              <form action="/dev/components" className="max-w-md">
                <SearchInput
                  name="q"
                  label="Search servers, tools and capabilities"
                  placeholder="Search servers, tools, capabilities"
                  shortcut="/"
                />
              </form>
            </Demo>
            <Demo label="Filter chips (URL state, no client JavaScript)">
              <Suspense fallback={<div className="h-8" />}>
                <FilterDemo searchParams={searchParams} />
              </Suspense>
            </Demo>
          </Block>

          <Block id="navigation" title="Navigation">
            <Demo label="Site header (all destinations shown as they will appear once live)">
              <div className="overflow-hidden rounded-lg border border-border">
                <SiteHeader
                  sticky={false}
                  primary={[
                    { label: "Explore", href: "#navigation" },
                    { label: "Benchmarks", href: "#charts" },
                    { label: "Stack Builder", href: "#catalog" },
                    { label: "Research", href: "#data" },
                    { label: "For Publishers", href: "#forms" },
                  ]}
                  secondary={[{ label: "Documentation", href: "#code" }]}
                  cta={{ label: "Get early access", href: "#forms" }}
                />
              </div>
            </Demo>
            <Demo label="Breadcrumbs">
              <Breadcrumbs
                items={[
                  { label: "Explore", href: "#navigation" },
                  { label: "Example Search Co", href: "#catalog" },
                  { label: "example_search" },
                ]}
              />
            </Demo>
          </Block>

          <Block id="data" title="Data & metrics">
            <Demo label="Stat tiles: measured values carry n; unknown never renders as zero">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile
                  label="Task success"
                  metric={{ status: "measured", value: 0.82, unit: "ratio", sampleSize: 40 }}
                  dataClass="synthetic_demo"
                />
                <StatTile
                  label="P95 latency"
                  metric={{ status: "measured", value: 6400, unit: "ms", sampleSize: 40 }}
                />
                <StatTile
                  label="Cost per successful task"
                  metric={{ status: "unknown", reason: "not_reported_by_provider" }}
                />
                <StatTile label="Servers in catalog" value="—" footnote="Available after catalog ingestion" />
              </div>
            </Demo>
            <Demo label="Comparison table">
              <Table caption="Example stack comparison">
                <THead>
                  <tr>
                    <TH>Stack</TH>
                    <SortableTH href="#data" direction="descending" numeric>
                      Success
                    </SortableTH>
                    <SortableTH href="#data" direction="none" numeric>
                      Cost / success
                    </SortableTH>
                    <SortableTH href="#data" direction="none" numeric>
                      P95
                    </SortableTH>
                    <TH numeric>Sample</TH>
                  </tr>
                </THead>
                <TBody>
                  {successRates.map((row) => (
                    <TR key={row.key}>
                      <TD className="font-medium">{row.label}</TD>
                      <TD numeric>
                        <MetricValue
                          metric={
                            row.value === null
                              ? { status: "unknown", reason: "insufficient_sample" }
                              : {
                                  status: "measured",
                                  value: row.value,
                                  unit: "ratio",
                                  sampleSize: row.n ?? 1,
                                  ci95: row.ci95,
                                }
                          }
                        />
                      </TD>
                      <TD numeric>
                        <MetricValue metric={{ status: "unknown", reason: "not_reported_by_provider" }} />
                      </TD>
                      <TD numeric>
                        {latency.find((l) => l.key === row.key)?.p95 ? (
                          `${(latency.find((l) => l.key === row.key)!.p95! / 1000).toFixed(1)}s`
                        ) : (
                          <MetricValue metric={{ status: "unknown", reason: "not_measured" }} />
                        )}
                      </TD>
                      <TD numeric>{row.n !== undefined ? <SampleSize n={row.n} /> : "—"}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </Demo>
          </Block>

          <Block id="catalog" title="Catalog">
            <Demo label="Provider identity (neutral monograms; no unverified third-party logos)">
              <div className="flex flex-wrap items-center gap-6">
                <ProviderIdentity name="Example Search Co" namespace="com.example.search" size="sm" />
                <ProviderIdentity name="Example Extract Ltd" namespace="io.github.example-extract" />
                <ProviderIdentity name="Example Crawl Inc" namespace="com.example.crawl" size="lg" />
              </div>
            </Demo>
            <Demo label="Tool cards">
              <div className="grid gap-4 md:grid-cols-2">
                {tools.map((tool) => (
                  <ToolCard key={tool.name} {...tool} />
                ))}
              </div>
            </Demo>
            <Demo label="Stack cards">
              <div className="grid gap-4 md:grid-cols-2">
                {stacks.map((stack) => (
                  <StackCard key={stack.name} {...stack} />
                ))}
              </div>
            </Demo>
          </Block>

          <Block id="overlays" title="Overlays">
            <div className="flex flex-wrap gap-3">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="secondary">Open dialog</Button>
                </DialogTrigger>
                <DialogContent
                  title="Replace example_search?"
                  description="Alternatives cover the same capability, but functional similarity does not guarantee they are interchangeable."
                >
                  <div className="flex justify-end gap-2">
                    <DialogClose asChild>
                      <Button variant="ghost">Cancel</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button>Keep current tool</Button>
                    </DialogClose>
                  </div>
                </DialogContent>
              </Dialog>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="secondary">Open drawer</Button>
                </DialogTrigger>
                <DrawerContent title="Evidence" description="Why this tool is in the stack.">
                  <EvidenceLegend className="!grid-cols-1" />
                </DrawerContent>
              </Dialog>
              <Tooltip content="Tooltips enhance; the same information is always available elsewhere.">
                <Button variant="ghost">Hover or focus me</Button>
              </Tooltip>
            </div>
            <Demo label="Tabs">
              <Tabs defaultValue="evidence">
                <TabsList aria-label="Tool detail">
                  <TabsTrigger value="evidence">Evidence</TabsTrigger>
                  <TabsTrigger value="schema">Input schema</TabsTrigger>
                  <TabsTrigger value="alternatives">Alternatives</TabsTrigger>
                </TabsList>
                <TabsContent value="evidence">
                  <p className="text-sm text-text-muted">No controlled experiments include this tool yet.</p>
                </TabsContent>
                <TabsContent value="schema">
                  <CodeBlock
                    code={`{ "type": "object", "properties": { "query": { "type": "string" } } }`}
                    language="json"
                  />
                </TabsContent>
                <TabsContent value="alternatives">
                  <p className="text-sm text-text-muted">Two tools in the catalog share this capability.</p>
                </TabsContent>
              </Tabs>
            </Demo>
          </Block>

          <Block id="states" title="States">
            <div className="grid gap-4 md:grid-cols-2">
              <EmptyState
                title="No tools match these filters"
                description="Try removing a filter or searching by capability instead."
                action={{ label: "Clear filters", href: "/dev/components#states" }}
              />
              <UnavailableState
                title="Benchmark results are not published yet"
                description="Experiments for this category are in progress. Methodology and tested configurations are available now."
                alternative={{ label: "Read the methodology", href: "#states" }}
              />
              <ErrorState
                title="Could not load the catalog"
                description="The request failed. Nothing was substituted."
              />
              <div className="rounded-lg border border-dashed border-border p-6">
                <LoadingState rows={3} label="Loading tools" />
              </div>
            </div>
            <Notice title="Private beta">The gateway is available to invited workspaces only.</Notice>
          </Block>

          <Block id="code" title="Code">
            <CommandLine command="claude mcp add --transport http stack https://gateway.example/mcp/stk_example0001" />
            <CodeBlock code={manifestExample} title="stack-manifest.json" language="json" />
          </Block>

          <Block id="charts" title="Charts">
            <ChartFrame
              title="Task success by stack"
              subtitle="Share of runs that completed the task, with 95% confidence intervals"
              dataClass="synthetic_demo"
              footnote="Stack D has too few runs to report. It is shown as Unknown, not as zero."
              table={{
                columns: [
                  { label: "Stack" },
                  { label: "Success", numeric: true },
                  { label: "95% CI", numeric: true },
                  { label: "n", numeric: true },
                ],
                rows: successRates.map((r) => [
                  r.label,
                  r.value === null ? "Unknown" : `${(r.value * 100).toFixed(1)}%`,
                  r.ci95 ? `${(r.ci95[0] * 100).toFixed(0)}–${(r.ci95[1] * 100).toFixed(0)}%` : "—",
                  r.n ?? "—",
                ]),
              }}
            >
              <RankedBarChart data={successRates} valueLabel="Task success rate" />
            </ChartFrame>

            <div className="grid gap-6 xl:grid-cols-2">
              <ChartFrame
                title="Cost versus quality"
                subtitle="Cost per successful task (USD) against mean quality score (0–1)"
                dataClass="synthetic_demo"
                legend={<ChartLegend items={costQuality.map((s, i) => ({ label: s.label, color: seriesColor(i) }))} />}
                table={{
                  columns: [
                    { label: "Model" },
                    { label: "Stack" },
                    { label: "Cost / success", numeric: true },
                    { label: "Quality", numeric: true },
                  ],
                  rows: costQuality.flatMap((s) =>
                    s.points.map((p) => [s.label, p.label, `$${p.x.toFixed(3)}`, p.y.toFixed(2)]),
                  ),
                }}
              >
                <ScatterPlot
                  series={costQuality}
                  x={{ label: "Cost per successful task", unit: "usd" }}
                  y={{ label: "Quality", unit: "score", domain: [0.5, 1] }}
                />
              </ChartFrame>

              <ChartFrame
                title="Latency distribution"
                subtitle="End-to-end task latency in seconds: box P25–P75, tick at median, whisker to P95"
                dataClass="synthetic_demo"
                table={{
                  columns: [
                    { label: "Stack" },
                    { label: "P50", numeric: true },
                    { label: "P95", numeric: true },
                    { label: "n", numeric: true },
                  ],
                  rows: latency.map((r) => [
                    r.label,
                    r.p50 === null ? "Unknown" : `${(r.p50 / 1000).toFixed(1)}s`,
                    r.p95 === null ? "Unknown" : `${(r.p95 / 1000).toFixed(1)}s`,
                    r.n ?? "—",
                  ]),
                }}
              >
                <LatencyDistribution rows={latency} />
              </ChartFrame>
            </div>

            <ChartFrame
              title="Tool selection by model"
              subtitle="Share of first tool calls, per model, on identical tasks"
              dataClass="synthetic_demo"
              table={{
                columns: [{ label: "Model" }, ...toolSelection.order.map((o) => ({ label: o.label, numeric: true }))],
                rows: toolSelection.rows.map((r) => [
                  r.label,
                  ...toolSelection.order.map((o) => `${r.segments.find((s) => s.key === o.key)?.value ?? 0}%`),
                ]),
              }}
            >
              <SegmentedBars rows={toolSelection.rows} segmentOrder={toolSelection.order} />
            </ChartFrame>
          </Block>
        </div>
      </div>
    </>
  );
}
