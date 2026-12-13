import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { EvidenceLegend } from "@/components/evidence/evidence-badge";
import { BlueprintCard } from "@/components/home/blueprint-card";
import { CompositionFlow } from "@/components/home/composition-flow";
import { IntegrationPreview } from "@/components/home/integration-preview";
import { IntentForm } from "@/components/home/intent-form";
import { PilotStudy } from "@/components/home/pilot-study";
import { RegistryFigures } from "@/components/home/registry-figures";
import { RunAnatomy } from "@/components/home/run-anatomy";
import { StatusTag, type ProductStatus } from "@/components/home/status-tag";
import { Section } from "@/components/layout/section";
import { buttonStyles } from "@/components/ui/button";
import {
  BLUEPRINTS,
  EXAMPLE_TASKS,
  PILOT_STUDY,
  PUBLICATIONS,
  findExample,
  pilotRuns,
  registrySnapshot,
} from "@/content/home";
import { formatDate, formatInt, percent } from "@/lib/format";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: `${site.name}: independent intelligence for AI agent tools` },
  description: site.description,
  alternates: { canonical: "/" },
};

const WORKFLOW: { step: string; title: string; body: string; status: ProductStatus }[] = [
  {
    step: "Compare",
    title: "Evidence before choice",
    body: "Controlled experiments run identical tasks, models and budgets across competing tools, and report what actually happened.",
    status: "research_in_progress",
  },
  {
    step: "Compose",
    title: "The smallest stack that covers the job",
    body: "Capabilities your agent needs, matched to real tools from the catalog, with the evidence and alternatives behind every choice.",
    status: "in_development",
  },
  {
    step: "Connect",
    title: "One endpoint, only the tools you chose",
    body: "A single authenticated MCP server for your agent, routing each call to the right provider with credentials kept server-side.",
    status: "planned",
  },
];

const PRINCIPLES = [
  "Same task, model, prompt and budget for every stack in a comparison.",
  "Failures, timeouts and excluded runs are reported, never dropped.",
  "Unknown values stay unknown. They are never rounded to zero.",
  "Small samples are labelled, and nothing is ranked without enough runs.",
  "Demo or synthetic data is never presented as research.",
  "Sponsorship never influences rankings or recommendations.",
];

export default function Home() {
  const snap = registrySnapshot;
  const t = snap.totals;
  const examples = EXAMPLE_TASKS.map(({ id, label, intent }) => ({ id, label, intent }));

  return (
    <>
      {/* 1 ── Hero: intent first ─────────────────────────────────────── */}
      <section aria-labelledby="hero-title" className="border-b border-border">
        <div className="container-page grid gap-10 py-14 md:py-20 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-end lg:gap-14">
          <div id="intent" className="scroll-mt-24">
            <p className="eyebrow text-accent-text">{site.tagline}</p>
            <h1
              id="hero-title"
              className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl"
            >
              Better agents start with better tools.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-text-muted">{site.description}</p>
            <div className="mt-8">
              <IntentForm examples={examples} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <Link href="#benchmarks" className={buttonStyles({ variant: "link" })}>
                Explore benchmarks <ArrowDown aria-hidden />
              </Link>
              <span className="text-text-subtle">
                The Stack Builder is in development; recommendations are not live yet.
              </span>
            </div>
          </div>
          <RegistryFigures snapshot={snap} />
        </div>
      </section>

      {/* 2 ── The problem ────────────────────────────────────────────── */}
      <Section id="problem" eyebrow="The problem" title="Choosing agent tools is still guesswork.">
        <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-3">
          <article className="flex flex-col gap-3 bg-canvas p-6">
            <h3 className="text-xl font-semibold tracking-tight">Too many tools.</h3>
            <p className="text-sm leading-relaxed text-text-muted">
              The official registry alone lists{" "}
              <strong className="font-semibold text-text">{formatInt(t.active)} active servers</strong> from{" "}
              {formatInt(t.namespaces)} publisher namespaces. Searching for a single provider returns third-party
              wrappers alongside the official server.
            </p>
          </article>
          <article className="flex flex-col gap-3 bg-canvas p-6">
            <h3 className="text-xl font-semibold tracking-tight">Too little evidence.</h3>
            <p className="text-sm leading-relaxed text-text-muted">
              A registry listing describes what a server says it does. It carries no measurement of whether it completes
              real tasks, how quickly, how reliably, or at what cost.
            </p>
          </article>
          <article className="flex flex-col gap-3 bg-canvas p-6">
            <h3 className="text-xl font-semibold tracking-tight">Too much integration friction.</h3>
            <p className="text-sm leading-relaxed text-text-muted">
              Every server brings its own transport, authentication and configuration.{" "}
              <strong className="font-semibold text-text">{percent(t.packageOnly, t.active)}%</strong> of listed servers
              only run locally from a package, and {formatInt(t.remoteDeclaresRequiredHeaders)} remote servers declare
              required credential headers.
            </p>
          </article>
        </div>
        <p className="mt-3 text-xs text-text-subtle">
          Figures from the Official MCP Registry, observed {formatDate(snap.observedAt)}.
        </p>
      </Section>

      {/* 3 ── Workflow ───────────────────────────────────────────────── */}
      <Section
        id="how-it-works"
        tone="raised"
        eyebrow="How it works"
        title="Compare. Compose. Connect."
        description="From a plain-language objective to a working tool stack your agent can call."
      >
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:items-center">
          <ol className="flex flex-col gap-6">
            {WORKFLOW.map((w, i) => (
              <li key={w.step} className="grid grid-cols-[2.5rem_1fr] gap-4">
                <span className="font-mono text-sm text-text-subtle tabular">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <h3 className="text-lg font-semibold tracking-tight">
                      {w.step}
                      <span className="text-text-muted">: {w.title}</span>
                    </h3>
                    <StatusTag status={w.status} />
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-text-muted">{w.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <CompositionFlow />
        </div>
      </Section>

      {/* 4 ── Benchmark intelligence ─────────────────────────────────── */}
      <Section
        id="benchmarks"
        eyebrow="Benchmark intelligence"
        title="Measured, not claimed."
        description="Our research agents run identical real-world tasks against competing tool stacks and publish what happens, including failures. The first study is being prepared; no results exist yet."
      >
        <PilotStudy study={PILOT_STUDY} runs={pilotRuns()} snapshot={snap} />
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PILOT_STUDY.measures.map((m) => (
            <p key={m} className="rounded-md border border-border px-3 py-2.5 text-sm text-text-muted">
              {m}
            </p>
          ))}
        </div>
      </Section>

      {/* 5 ── Capability blueprints ──────────────────────────────────── */}
      <Section
        id="blueprints"
        tone="raised"
        eyebrow="Start from a use case"
        title="Capability blueprints"
        description="What an agent needs for common jobs, before any vendor is chosen. Matching tools from the catalog will appear here once it launches."
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {BLUEPRINTS.map((b) => {
            const example = findExample(b.exampleId)!;
            return <BlueprintCard key={b.exampleId} blueprint={b} example={example} />;
          })}
        </div>
      </Section>

      {/* 6 ── Research credibility ───────────────────────────────────── */}
      <Section id="method" eyebrow="How we measure" title="Every number has a run behind it.">
        <div className="grid gap-12 lg:grid-cols-2">
          <div>
            <h3 className="mb-6 text-sm font-medium text-text-muted">Anatomy of a Stack Lab run</h3>
            <RunAnatomy />
          </div>
          <div>
            <h3 className="mb-6 text-sm font-medium text-text-muted">Rules we hold ourselves to</h3>
            <ul className="flex flex-col divide-y divide-border border-y border-border">
              {PRINCIPLES.map((p) => (
                <li key={p} className="py-3 text-sm leading-relaxed text-text">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-12">
          <h3 className="mb-4 text-sm font-medium text-text-muted">
            Every recommendation states its evidence level, never a confidence score
          </h3>
          <EvidenceLegend />
        </div>
      </Section>

      {/* 7 ── Integration ────────────────────────────────────────────── */}
      <Section
        id="connect"
        tone="raised"
        eyebrow="Connect"
        title="One endpoint. Only the tools you chose."
        description="The Stack Gateway will expose your selected tools from several providers as a single MCP server, with deterministic routing, per-tool allowlists and read-only defaults."
      >
        <IntegrationPreview />
      </Section>

      {/* 8 ── Publishers ─────────────────────────────────────────────── */}
      <Section id="publishers">
        <div className="grid gap-8 rounded-lg border border-border bg-surface p-6 md:p-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div>
            <p className="eyebrow text-accent-text">For MCP publishers</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance md:text-3xl">
              Understand how AI agents discover, select, and use your tools.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-text-muted">
              The publisher program opens with our research launch. Participation never buys a ranking: independent
              evaluations and commercial collaboration are kept separate.
            </p>
          </div>
          <ul className="flex flex-col gap-3 text-sm">
            {[
              ["Independent evaluation", "Your tools measured on real tasks, with methodology you can inspect."],
              ["Capability intelligence", "How your schemas and descriptions compare with alternatives."],
              ["Adoption insights", "Aggregated, anonymized signals on how agents select your tools."],
              ["Private evaluations", "Pre-release testing that stays private until you choose otherwise."],
            ].map(([title, body]) => (
              <li key={title} className="rounded-md border border-border bg-canvas-2 p-4">
                <p className="font-medium text-text">{title}</p>
                <p className="mt-1 leading-relaxed text-text-muted">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* 9 ── Latest research (only when real publications exist) ────── */}
      {PUBLICATIONS.length > 0 && (
        <Section id="research" eyebrow="Latest research" title="Research">
          <ul className="grid gap-4 md:grid-cols-3">
            {PUBLICATIONS.map((p) => (
              <li key={p.slug} className="rounded-lg border border-border p-5">
                <p className="font-mono text-xs text-text-subtle">{formatDate(p.publishedAt)}</p>
                <p className="mt-2 font-semibold">{p.title}</p>
                <p className="mt-2 text-sm text-text-muted">{p.summary}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 10 ── Final CTA ─────────────────────────────────────────────── */}
      <section aria-labelledby="cta-title" className="border-t border-border bg-canvas-2">
        <div className="container-page flex flex-col items-start gap-8 py-16 md:flex-row md:items-end md:justify-between md:py-24">
          <div>
            <p className="eyebrow text-accent-text">Stack Intelligence</p>
            <h2 id="cta-title" className="mt-3 text-3xl font-semibold tracking-tight text-balance md:text-5xl">
              Every agent deserves the right tools.
            </h2>
            <p className="mt-4 font-mono text-sm text-text-muted">Compare · Compose · Connect</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="#intent" className={buttonStyles({ size: "lg" })}>
              Find my stack <ArrowRight aria-hidden />
            </Link>
            <Link href="#benchmarks" className={buttonStyles({ variant: "secondary", size: "lg" })}>
              Explore benchmarks
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
