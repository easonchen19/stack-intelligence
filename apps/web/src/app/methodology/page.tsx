import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DATA_CLASS_META } from "@/components/evidence/data-class-badge";
import { EvidenceLegend } from "@/components/evidence/evidence-badge";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/layout/page-header";
import { PILOT_STUDY, pilotRuns } from "@/content/home";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Methodology",
  description: `How ${site.name} sources catalog data, labels evidence, builds recommendations and will run controlled benchmarks, and the rules that keep the research independent.`,
  alternates: { canonical: "/methodology" },
};

const SECTIONS = [
  { id: "principles", label: "Principles" },
  { id: "data-classes", label: "Data classes" },
  { id: "catalog", label: "The catalog" },
  { id: "evidence", label: "Evidence levels" },
  { id: "recommendations", label: "Recommendations" },
  { id: "experiments", label: "Controlled experiments" },
  { id: "independence", label: "Independence" },
  { id: "corrections", label: "Corrections" },
] as const;

function Status({ status }: { status: "in_use" | "planned" }) {
  return status === "in_use" ? <Badge tone="positive">In use</Badge> : <Badge tone="outline">Planned</Badge>;
}

function Section({
  id,
  title,
  status,
  children,
}: {
  id: string;
  title: string;
  status?: "in_use" | "planned";
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 border-t border-border pt-10 first:border-t-0 first:pt-0"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={id} className="display-2 scroll-mt-24 text-2xl md:text-3xl">
          {title}
        </h2>
        {status && <Status status={status} />}
      </div>
      <div className="flex max-w-prose flex-col gap-4 leading-relaxed text-text-muted">{children}</div>
    </section>
  );
}

const DATA_CLASS_USE: Record<keyof typeof DATA_CLASS_META, { text: string; status: "in_use" | "planned" }> = {
  registry_metadata: { text: "Catalog records, the registry report, homepage figures.", status: "in_use" },
  observed_public_config: { text: "Tools observed through approved tools/list discovery.", status: "in_use" },
  controlled_experiment: { text: `${site.name} Lab benchmark results. None published yet.`, status: "planned" },
  external_production_telemetry: {
    text: "Aggregated, anonymized gateway workloads, once the gateway is live and customers opt in.",
    status: "planned",
  },
  synthetic_demo: {
    text: "Design previews and tests only. Always labelled; never shown as research.",
    status: "in_use",
  },
};

const a = "font-medium text-accent-text underline underline-offset-2 hover:text-text";

export default function MethodologyPage() {
  const d = PILOT_STUDY.design;
  return (
    <>
      <PageHeader
        eyebrow="Methodology"
        title="How we know what we claim"
        description="Where our data comes from, how we label it, how recommendations are built and how controlled benchmarks will run. Parts marked planned describe the protocol we have committed to before running it."
        meta={<span>Version 1.0 · 14 Dec 2026</span>}
      />
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-24 flex flex-col gap-1 text-sm">
            <p className="eyebrow mb-2 text-text-subtle">On this page</p>
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="py-1 text-text-muted hover:text-text">
                {s.label}
              </a>
            ))}
          </nav>
        </aside>
        <div className="flex min-w-0 flex-col gap-10">
          <Section id="principles" title="Principles">
            <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-text-subtle">
              <li>Every public number has a source, an observation date and a data class.</li>
              <li>Missing data is unknown, never zero, and is shown as such.</li>
              <li>We publish failures and exclusions alongside successes.</li>
              <li>We never present simulated or synthetic data as research.</li>
              <li>Commercial relationships never change rankings or recommendations.</li>
            </ul>
          </Section>

          <Section id="data-classes" title="Data classes">
            <p>
              Everything we show belongs to one of five classes, and the class is labelled wherever the data appears.
            </p>
            <dl className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
              {(Object.keys(DATA_CLASS_META) as (keyof typeof DATA_CLASS_META)[]).map((k) => (
                <div key={k} className="grid gap-2 p-4 sm:grid-cols-[13rem_1fr_auto] sm:items-center sm:gap-4">
                  <dt className="text-sm font-medium text-text">{DATA_CLASS_META[k].label}</dt>
                  <dd className="text-sm">{DATA_CLASS_USE[k].text}</dd>
                  <dd>
                    <Status status={DATA_CLASS_USE[k].status} />
                  </dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="catalog" title="The catalog" status="in_use">
            <p>
              <strong className="text-text">Source.</strong> The Official MCP Registry. Our ingestion reads every page
              of its API, validates each entry against a strict schema, keeps the latest version of each server, and
              stores the source URL, observation time and a content hash with every record. Each run is logged,
              including failures. The production catalog re-syncs incrementally on every deploy.
            </p>
            <p>
              <strong className="text-text">Tools.</strong> The registry lists servers, not tools. We observe tools by
              calling <code className="font-mono text-sm">tools/list</code> only on an approved list of official
              endpoints, with no credentials, through a guard that blocks private networks, redirects and oversized
              responses. Tool descriptions and schemas are publisher-supplied and displayed as untrusted text.
            </p>
            <p>
              <strong className="text-text">Capabilities.</strong> Servers are mapped to functional roles in two ways,
              always labelled: <em>keyword matches</em> on registry text (useful but noisy) and <em>reviewed</em>{" "}
              mappings we have checked against the provider&apos;s own description.
            </p>
            <p>
              <strong className="text-text">What we never do.</strong> Install or run publisher packages, connect to
              URLs submitted to us, or treat a familiar name as proof of who published a server. Our{" "}
              <Link href="/research/state-of-the-mcp-registry-december-2026" className={a}>
                registry report
              </Link>{" "}
              shows why the last point matters.
            </p>
          </Section>

          <Section id="evidence" title="Evidence levels">
            <p>
              Recommendations state their evidence instead of a confidence score. Today every recommendation is a{" "}
              <em>candidate</em>: the higher levels need data we have not yet collected.
            </p>
            <EvidenceLegend className="lg:grid-cols-2" />
          </Section>

          <Section id="recommendations" title="How recommendations are built" status="in_use">
            <ol className="flex list-decimal flex-col gap-2 pl-5 marker:text-text-subtle">
              <li>
                <strong className="text-text">Read the objective.</strong> Keyword rules map the description to required
                and optional capabilities, quoting the words that triggered each one. An optional language-model reader
                exists but is switched off; when used, its output is validated the same way.
              </li>
              <li>
                <strong className="text-text">Retrieve candidates</strong> from the catalog: reviewed mappings, observed
                tools and keyword matches.
              </li>
              <li>
                <strong className="text-text">Filter for eligibility.</strong> Only active servers qualify, and by
                default only those with a hosted endpoint; every exclusion is shown with its reason.
              </li>
              <li>
                <strong className="text-text">Compose</strong> the smallest set of servers that covers the requirements
                (a greedy set cover), preferring servers that cover several capabilities.
              </li>
              <li>
                <strong className="text-text">Order by evidence,</strong> then by observed tools and documentation. Ties
                are disclosed and broken alphabetically, never by an invented score. Cost and latency stay &quot;not
                measured&quot; until we measure them.
              </li>
            </ol>
            <p>
              Try it in the{" "}
              <Link href="/builder" className={a}>
                Stack Builder
              </Link>
              ; every pick explains itself.
            </p>
          </Section>

          <Section id="experiments" title="Controlled experiments" status="planned">
            <p>
              {site.name} Lab, our internal research runner, will execute identical tasks against competing stacks. The
              first study,{" "}
              <Link href="/benchmarks" className={a}>
                {PILOT_STUDY.title.toLowerCase()}
              </Link>
              , is designed as {d.tasks} tasks × {d.stacks} stacks × {d.models} models × {d.trials} trial ={" "}
              {pilotRuns()} runs.
            </p>
            <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-text-subtle">
              <li>
                <strong className="text-text">Controls.</strong> Task, model version, system prompt, tool-call limit,
                token limit, timeout and budget are fixed across the stacks being compared; run order is randomised.
              </li>
              <li>
                <strong className="text-text">Tasks.</strong> Stable IDs, versioned prompts, required capabilities,
                expected output formats and verifiable success criteria or rubrics.
              </li>
              <li>
                <strong className="text-text">Measurements.</strong> Every tool call, its latency, errors, retries and
                timeouts; token use and provider cost when reported; the final outcome and its evaluation evidence.
              </li>
              <li>
                <strong className="text-text">Evaluation.</strong> Deterministic checks wherever possible; for
                qualitative tasks, an independent LLM grader calibrated against human-labelled examples, with its
                version recorded.
              </li>
              <li>
                <strong className="text-text">Selection vs quality.</strong> Which tool a model prefers is reported
                separately from whether the task succeeded.
              </li>
              <li>
                <strong className="text-text">Statistics.</strong> Rates come with 95% intervals; small samples are
                labelled and not ranked; differences are not called significant unless the data supports it.
              </li>
              <li>
                <strong className="text-text">Integrity.</strong> Live runs never fall back to mock responses. Failed,
                incomplete and excluded runs are published with reasons. Every paid run needs an approved budget and a
                dry run first.
              </li>
              <li>
                <strong className="text-text">Reproducibility.</strong> Task dataset, configuration, raw event logs and
                aggregates are versioned and published with each result.
              </li>
            </ul>
          </Section>

          <Section id="independence" title="Independence">
            <p>
              Publishers can work with us on private evaluations, technical feedback and distribution. Those
              relationships are disclosed and never influence benchmark results, rankings or recommendations. We do not
              accept payment for placement.{" "}
              <Link href="/publishers" className={a}>
                About the publisher program
              </Link>
              .
            </p>
          </Section>

          <Section id="corrections" title="Corrections">
            <p>
              Reports carry publication and update dates. When we find or are told about an error, we correct the
              report, note the change and keep the earlier dataset available. Publishers who think a record about their
              server is wrong can tell us through the{" "}
              <Link href="/publishers/submit" className={a}>
                publisher form
              </Link>
              .
            </p>
          </Section>
        </div>
      </div>
    </>
  );
}
