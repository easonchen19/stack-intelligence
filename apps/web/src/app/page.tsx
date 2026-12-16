import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LandingViewed } from "@/components/analytics/mixpanel";
import { EvidenceLegend } from "@/components/evidence/evidence-badge";
import { Announcement } from "@/components/home/announcement";
import { BlueprintCard } from "@/components/home/blueprint-card";
import { GalaxyHero } from "@/components/home/galaxy-hero";
import { FeatureRow, UiPanel } from "@/components/home/feature-row";
import { HeroStats } from "@/components/home/hero-stats";
import { IntentForm } from "@/components/home/intent-form";
import { BuilderPanel, CheckList, GatewayPanel, PilotPanel, RegistryPanel, RunPanel } from "@/components/home/panels";
import { RegistryStrip } from "@/components/home/registry-strip";
import { StatusTag } from "@/components/home/status-tag";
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
import { formatDate, formatInt } from "@/lib/format";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: `${site.name}: independent intelligence for AI agent tools` },
  description: site.description,
  alternates: { canonical: "/" },
};

const PRINCIPLES = [
  "Same task, model, prompt and budget per comparison",
  "Failures, timeouts and exclusions reported",
  "Unknown stays unknown, never zero",
  "No rankings without enough runs",
  "Synthetic data never shown as research",
  "Sponsorship never affects rankings",
] as const;

const PUBLISHER_OFFERINGS = [
  "Independent evaluation on real tasks",
  "Capability and schema intelligence",
  "Aggregated, anonymized adoption insights",
  "Private pre-release evaluations",
] as const;

export default function Home() {
  const snap = registrySnapshot;
  const examples = EXAMPLE_TASKS.map(({ id, label, intent }) => ({ id, label, intent }));
  const companyExample = findExample("company-intelligence")!;
  const companyBlueprint = BLUEPRINTS.find((b) => b.exampleId === "company-intelligence")!;

  return (
    <>
      <LandingViewed />
      <Announcement href="/benchmarks" cta="See the study design">
        Pilot study in preparation: {pilotRuns()} controlled runs across competing web-research stacks.
      </Announcement>

      {/* ── Hero: animated galaxy behind (wide) or above (narrow) the copy ── */}
      <section aria-labelledby="hero-title" className="relative overflow-hidden">
        <GalaxyHero className="h-56 sm:h-72 lg:absolute lg:inset-0 lg:h-auto" />
        <div className="container-page relative z-10 pb-14 md:pb-20 lg:flex lg:min-h-[720px] lg:items-center lg:py-16">
          <div id="intent" className="scroll-mt-24 lg:max-w-[560px]">
            <h1 id="hero-title" className="display-1 text-[2.75rem] text-balance sm:text-6xl lg:text-7xl">
              Better agents start with better tools.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-text-muted">{site.description}</p>
            <div className="mt-8 max-w-xl">
              <IntentForm examples={examples} />
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href="/benchmarks" className={buttonStyles({ variant: "secondary" })}>
                Explore benchmarks
              </Link>
              <span className="text-sm text-text-subtle">
                Recommendations use the live catalog. None is benchmark-tested yet.
              </span>
            </div>
            <div className="mt-10">
              <HeroStats snapshot={snap} />
            </div>
          </div>
        </div>
        <p className="container-page relative z-10 pb-6 text-[11px] leading-snug text-text-subtle lg:-mt-12 lg:text-right">
          Logos show example providers that publish their own server in the Official MCP Registry. No affiliation or
          endorsement.
        </p>
      </section>

      <RegistryStrip snapshot={snap} />

      {/* ── Problem ──────────────────────────────────────────────────── */}
      <FeatureRow
        id="problem"
        kicker="The problem"
        title="Choosing agent tools is still guesswork."
        body={
          <>
            <p>
              The official registry lists {formatInt(snap.totals.active)} active MCP servers from{" "}
              {formatInt(snap.totals.namespaces)} publishers. Searching for one provider returns third-party wrappers
              alongside the official server.
            </p>
            <p className="mt-4">
              Listings describe what a server says it does. None of them measure whether it completes real tasks, how
              quickly, how reliably, or at what cost.
            </p>
          </>
        }
        panel={<RegistryPanel snapshot={snap} />}
      />

      {/* ── Compare ──────────────────────────────────────────────────── */}
      <FeatureRow
        id="benchmarks"
        reverse
        kicker="Compare"
        title="Measured, not claimed."
        body="Our research agents run identical real-world tasks against competing tool stacks, with the same model, prompt and budget, and publish what happens, including failures. The first study is being prepared; no results exist yet."
        link={{ label: "See the study design", href: "/benchmarks" }}
        panel={<PilotPanel study={PILOT_STUDY} runs={pilotRuns()} snapshot={snap} />}
      />

      {/* ── Compose ──────────────────────────────────────────────────── */}
      <FeatureRow
        id="compose"
        kicker="Compose"
        title="The smallest stack that covers the job."
        body="Describe what your agent does. The Stack Builder identifies the capabilities it needs, matches real tools from the catalog, and shows the evidence and alternatives behind every choice."
        link={{
          label: "Open the Stack Builder",
          href: `/builder?example=${companyExample.id}&intent=${encodeURIComponent(companyExample.intent)}`,
        }}
        panel={<BuilderPanel example={companyExample} blueprint={companyBlueprint} />}
      />

      {/* ── Connect ──────────────────────────────────────────────────── */}
      <FeatureRow
        id="connect"
        reverse
        kicker="Connect"
        title="One endpoint. Only the tools you chose."
        body="The Stack Gateway will expose your selected tools from several providers as one MCP server: deterministic routing, per-tool allowlists, read-only defaults and credentials kept server-side."
        extra={<StatusTag status="planned" />}
        panel={<GatewayPanel />}
      />

      {/* ── Method ───────────────────────────────────────────────────── */}
      <FeatureRow
        id="method"
        kicker="How we measure"
        title="Every number has a run behind it."
        body="Each result traces back to versioned tasks, pinned models and recorded tool calls. These are the rules we hold ourselves to:"
        extra={<CheckList items={PRINCIPLES} />}
        link={{ label: "Read the methodology", href: "/methodology" }}
        panel={<RunPanel />}
      />

      <section aria-labelledby="evidence-heading" className="pb-20 md:pb-28">
        <div className="container-page">
          <h2 id="evidence-heading" className="display-2 text-2xl md:text-3xl">
            Evidence levels, not confidence scores
          </h2>
          <p className="mt-3 max-w-2xl text-text-muted">
            Every recommendation states which kind of evidence supports it.
          </p>
          <EvidenceLegend className="mt-8" />
        </div>
      </section>

      {/* ── Blueprints ───────────────────────────────────────────────── */}
      <section
        id="blueprints"
        aria-labelledby="blueprints-heading"
        className="scroll-mt-20 border-t border-border py-20 md:py-28"
      >
        <div className="container-page">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 id="blueprints-heading" className="display-2 text-3xl md:text-[2.5rem]">
                Start from a use case
              </h2>
              <p className="mt-3 max-w-2xl text-lg text-text-muted">
                What an agent needs for common jobs, before any vendor is chosen. Each opens in the Stack Builder with
                matching servers from the live catalog.
              </p>
            </div>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {BLUEPRINTS.map((b) => (
              <div key={b.exampleId} className="reveal">
                <BlueprintCard blueprint={b} example={findExample(b.exampleId)!} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Publishers ───────────────────────────────────────────────── */}
      <FeatureRow
        id="publishers"
        reverse
        kicker="For MCP publishers"
        title="Understand how AI agents discover, select, and use your tools."
        body="See how your servers appear in the registry, and tell us about the tools you publish. Participation never buys a ranking: independent evaluations and commercial collaboration stay separate."
        link={{ label: "For publishers", href: "/publishers" }}
        panel={
          <UiPanel title="Publisher program" meta="Inquiries open">
            <CheckList items={PUBLISHER_OFFERINGS} columns={1} />
          </UiPanel>
        }
      />

      {/* ── Latest research (only when real publications exist) ──────── */}
      {PUBLICATIONS.length > 0 && (
        <section id="research" aria-labelledby="research-heading" className="py-20">
          <div className="container-page">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <h2 id="research-heading" className="display-2 text-3xl">
                Latest research
              </h2>
              <Link href="/research" className="inline-flex items-center gap-1 text-sm font-medium text-accent-text">
                All research <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
            <ul className="mt-8 grid gap-4 md:grid-cols-3">
              {PUBLICATIONS.slice(0, 3).map((p) => (
                <li key={p.slug}>
                  <Link
                    href={`/research/${p.slug}`}
                    className="block h-full rounded-lg border border-border bg-surface p-5 transition-colors hover:border-border-strong"
                  >
                    <p className="font-mono text-xs text-text-subtle">
                      {p.category} · {formatDate(p.publishedAt)}
                    </p>
                    <p className="mt-2 font-semibold">{p.title}</p>
                    <p className="mt-2 text-sm text-text-muted">{p.summary}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ── Final CTA ────────────────────────────────────────────────── */}
      <section aria-labelledby="cta-title" className="border-t border-border">
        <div className="container-page flex flex-col items-center py-20 text-center md:py-28">
          <h2 id="cta-title" className="display-1 text-4xl text-balance md:text-6xl">
            Every agent deserves the right tools.
          </h2>
          <p className="mt-4 text-lg text-text-muted">Compare. Compose. Connect.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="#intent" className={buttonStyles({ size: "lg" })}>
              Find my stack <ArrowRight aria-hidden />
            </Link>
            <Link href="/research" className={buttonStyles({ variant: "secondary", size: "lg" })}>
              Read the research
            </Link>
            <Link href="/early-access" className={buttonStyles({ variant: "ghost", size: "lg" })}>
              Get early access
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
