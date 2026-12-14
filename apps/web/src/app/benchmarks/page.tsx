import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "@/components/forms/signup-form";
import { PilotPanel } from "@/components/home/panels";
import { StatusTag } from "@/components/home/status-tag";
import { PageHeader } from "@/components/layout/page-header";
import { Notice } from "@/components/states/states";
import { PILOT_STUDY, pilotRuns, registrySnapshot } from "@/content/home";

export const metadata: Metadata = {
  title: "Benchmarks",
  description:
    "Controlled benchmarks of MCP tools and stacks on real tasks. Our first study is in preparation; no results have been published yet. See the design and the rules we publish by.",
  alternates: { canonical: "/benchmarks" },
};

const METRICS: [string, string, string][] = [
  ["Task completion", "Share of runs whose final output meets the task's success criteria.", "% of runs"],
  [
    "Output quality",
    "Score against a versioned rubric; deterministic checks first, calibrated LLM grading where needed.",
    "rubric score",
  ],
  [
    "Tool-call success",
    "Share of tool calls that returned without protocol, transport or provider errors.",
    "% of calls",
  ],
  ["Latency", "End-to-end run time and per-call time, reported as P50 and P95.", "seconds"],
  [
    "Cost per successful task",
    "Model and provider spend divided by successful runs. Unknown when a provider doesn't report cost.",
    "USD",
  ],
  ["Retries and timeouts", "Bounded retries and timeouts per run, reported separately from failures.", "count"],
  ["Tool selection", "Which available tools the model chose, kept separate from output quality.", "% of calls"],
];

const RULES = [
  "Same task, model version, prompt and budget for every stack in a comparison.",
  "Every run is published: failures, timeouts and excluded runs included, with reasons.",
  "Missing measurements are reported as unknown, never as zero.",
  "Uncertainty is shown with every rate; small samples are labelled and never ranked.",
  "No ranking is published without enough comparable runs per stack.",
  "Sponsorship and collaboration never change results or rankings.",
];

export default function BenchmarksPage() {
  const d = PILOT_STUDY.design;
  return (
    <>
      <PageHeader
        eyebrow="Benchmarks"
        title="Controlled benchmarks, in preparation"
        description="Our research agents will run identical real-world tasks against competing MCP tool stacks and publish everything that happens. The first study is being prepared; this page shows its design and the rules we publish by."
        meta={
          <>
            <StatusTag status="research_in_progress" />
            <span>
              Study {PILOT_STUDY.id} v{PILOT_STUDY.version}
            </span>
          </>
        }
      />
      <div className="container-page flex flex-col gap-14 py-12">
        <Notice title="No benchmark results have been published yet.">
          Nothing on this page is a measurement. When the first runs complete, results will appear here with their
          sample sizes, uncertainty and the full list of included and excluded runs.
        </Notice>

        <section
          aria-labelledby="pilot"
          className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start"
        >
          <div className="flex flex-col gap-4">
            <h2 id="pilot" className="display-2 text-3xl text-balance">
              First study: {PILOT_STUDY.title.toLowerCase()}
            </h2>
            <p className="leading-relaxed text-text-muted">
              {d.tasks} real tasks, {d.stacks} candidate stacks, {d.models} models and {d.trials} trial each:{" "}
              {pilotRuns()} runs. Tasks have stable IDs, versioned prompts, expected output formats and verifiable
              success criteria. A no-tool baseline runs alongside where it is meaningful.
            </p>
            <p className="leading-relaxed text-text-muted">
              Before any paid run, each provider&apos;s official endpoint, authentication, terms and pricing are
              verified. Two candidate providers currently list no hosted endpoint in the Official MCP Registry, and we
              don&apos;t execute local packages, so their stacks wait on a verified endpoint or a revised configuration.
            </p>
            <p className="leading-relaxed text-text-muted">
              Until results exist,{" "}
              <Link
                href="/builder?example=deep-research"
                className="font-medium text-accent-text underline underline-offset-4 hover:decoration-2"
              >
                compose a web research stack from the catalog
              </Link>
              . Its picks are labelled as untested candidates.
            </p>
          </div>
          <PilotPanel study={PILOT_STUDY} runs={pilotRuns()} snapshot={registrySnapshot} showReadiness />
        </section>

        <section aria-labelledby="metrics">
          <h2 id="metrics" className="display-2 text-3xl">
            What we will measure
          </h2>
          <dl className="mt-6 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2">
            {METRICS.map(([term, def, unit]) => (
              <div key={term} className="flex flex-col gap-1 bg-surface p-5 sm:last:odd:col-span-2">
                <dt className="flex items-baseline justify-between gap-3 font-medium">
                  {term} <span className="font-mono text-2xs font-normal text-text-subtle">{unit}</span>
                </dt>
                <dd className="text-sm leading-relaxed text-text-muted">{def}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="rules" className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 id="rules" className="display-2 text-3xl">
              Rules we publish by
            </h2>
            <ol className="mt-6 flex flex-col gap-3">
              {RULES.map((r, i) => (
                <li key={r} className="flex gap-3 leading-relaxed text-text-muted">
                  <span className="font-mono text-sm text-accent-text tabular">{String(i + 1).padStart(2, "0")}</span>
                  {r}
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm text-text-muted">
              The full protocol is in our{" "}
              <Link href="/methodology" className="font-medium text-accent-text underline underline-offset-2">
                methodology
              </Link>
              .
            </p>
          </div>
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-6">
            <h2 className="text-lg font-semibold tracking-tight">Be first to see the results</h2>
            <p className="text-sm text-text-muted">
              One email when the first study is published. Meanwhile, our{" "}
              <Link href="/research" className="font-medium text-accent-text underline underline-offset-2">
                registry analysis
              </Link>{" "}
              is available now.
            </p>
            <SignupForm variant="compact" path="/benchmarks" idPrefix="benchmark-updates" interest="benchmarks" />
          </div>
        </section>
      </div>
    </>
  );
}
