import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import { SignupForm } from "@/components/forms/signup-form";
import { StatusTag } from "@/components/home/status-tag";
import { PageHeader } from "@/components/layout/page-header";
import { PUBLICATIONS } from "@/content/research/publications";
import { PILOT_STUDY, pilotRuns } from "@/content/home";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Research",
  description:
    "Independent research on AI agent tools: analyses of public MCP data today, controlled benchmarks as our studies complete. Every report links its data and method.",
  alternates: { canonical: "/research" },
};

export default function ResearchPage() {
  return (
    <>
      <PageHeader
        eyebrow="Research"
        title="Independent research on AI agent tools"
        description="We publish what we can show. Today that means analyses of public registry and catalog data, including offline retrieval studies; controlled execution benchmarks follow once our first study has run. Every report links its data, its method and its limits."
      />
      <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="publications">
          <h2 id="publications" className="eyebrow mb-4 text-text-muted">
            Publications
          </h2>
          <ol className="flex flex-col divide-y divide-border border-y border-border">
            {PUBLICATIONS.map((p) => (
              <li key={p.slug} className="py-6">
                <article className="flex flex-col gap-2">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-text-subtle">
                    <time dateTime={p.publishedAt}>{formatDate(p.publishedAt)}</time>
                    <span>{p.category}</span>
                  </p>
                  <h3 className="display-2 text-2xl text-balance">
                    <Link href={`/research/${p.slug}`} className="hover:text-accent-text">
                      {p.title}
                    </Link>
                  </h3>
                  <p className="max-w-prose leading-relaxed text-text-muted">{p.summary}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <DataClassBadge dataClass={p.dataClass} />
                    <Link
                      href={`/research/${p.slug}`}
                      className="inline-flex items-center gap-1 text-sm font-medium text-accent-text hover:text-text"
                    >
                      Read the report <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ol>
        </section>
        <aside className="flex flex-col gap-6">
          <section aria-labelledby="in-progress" className="rounded-lg border border-border bg-surface p-5">
            <h2 id="in-progress" className="text-base font-semibold tracking-tight">
              In progress
            </h2>
            <div className="mt-3 flex flex-col gap-2">
              <StatusTag status="research_in_progress" />
              <p className="text-sm font-medium">{PILOT_STUDY.title}</p>
              <p className="text-sm leading-relaxed text-text-muted">
                A controlled study of {pilotRuns()} runs across competing web-research stacks. No runs have been
                executed yet.
              </p>
              <Link href="/benchmarks" className="text-sm font-medium text-accent-text hover:text-text">
                See the study design
              </Link>
            </div>
          </section>
          <section aria-labelledby="how" className="rounded-lg border border-border bg-surface p-5">
            <h2 id="how" className="text-base font-semibold tracking-tight">
              How we work
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              Data classes, evidence levels, experiment controls and our independence policy.
            </p>
            <Link
              href="/methodology"
              className="mt-3 inline-block text-sm font-medium text-accent-text hover:text-text"
            >
              Read the methodology
            </Link>
          </section>
          <section aria-labelledby="subscribe" className="rounded-lg border border-border bg-surface p-5">
            <h2 id="subscribe" className="text-base font-semibold tracking-tight">
              Research updates
            </h2>
            <p className="mt-1 mb-4 text-sm text-text-muted">One email when we publish. No other mail.</p>
            <SignupForm variant="compact" path="/research" idPrefix="research-updates" />
          </section>
        </aside>
      </div>
    </>
  );
}
