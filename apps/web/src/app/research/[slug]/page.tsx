import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Code, Download, LayoutDashboard } from "lucide-react";
import { TrackEvent } from "@/components/analytics/track-event";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import {
  CAPABILITY_INTELLIGENCE_REPORT_SECTIONS,
  CapabilityIntelligenceReportBody,
} from "@/components/research/capability-intelligence-report-body";
import { SignupForm } from "@/components/forms/signup-form";
import { PageHeader } from "@/components/layout/page-header";
import { REGISTRY_REPORT_SECTIONS, RegistryReportBody } from "@/components/research/registry-report-body";
import {
  TOOL_EXPOSURE_COST_REPORT_SECTIONS,
  ToolExposureCostReportBody,
} from "@/components/research/tool-exposure-cost-report-body";
import {
  TOOL_SELECTION_REPORT_SECTIONS,
  ToolSelectionReportBody,
} from "@/components/research/tool-selection-report-body";
import {
  TOOL_DISCOVERY_REPORT_SECTIONS,
  ToolDiscoveryReportBody,
} from "@/components/research/tool-discovery-report-body";
import { JsonLd } from "@/components/seo/json-ld";
import { ShareLinks } from "@/components/seo/share-links";
import { buttonStyles } from "@/components/ui/button";
import { getPublication, PUBLICATIONS } from "@/content/research/publications";
import { formatDate } from "@/lib/format";
import { site, siteUrl } from "@/lib/site";

const BODIES = {
  registry: { sections: REGISTRY_REPORT_SECTIONS, Body: RegistryReportBody },
  "tool-discovery": { sections: TOOL_DISCOVERY_REPORT_SECTIONS, Body: ToolDiscoveryReportBody },
  "capability-intelligence": {
    sections: CAPABILITY_INTELLIGENCE_REPORT_SECTIONS,
    Body: CapabilityIntelligenceReportBody,
  },
  "tool-exposure-cost": { sections: TOOL_EXPOSURE_COST_REPORT_SECTIONS, Body: ToolExposureCostReportBody },
  "tool-selection": { sections: TOOL_SELECTION_REPORT_SECTIONS, Body: ToolSelectionReportBody },
} as const;

export function generateStaticParams() {
  return PUBLICATIONS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/research/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const pub = getPublication(slug);
  if (!pub) return { title: "Report not found", robots: { index: false } };
  return {
    title: pub.title,
    description: pub.summary,
    alternates: { canonical: `/research/${pub.slug}` },
    authors: [{ name: pub.author }],
    openGraph: {
      type: "article",
      title: pub.title,
      description: pub.summary,
      publishedTime: pub.publishedAt,
      modifiedTime: pub.updatedAt,
      authors: [pub.author],
    },
    twitter: { card: "summary_large_image", title: pub.title, description: pub.summary },
  };
}

export default async function ResearchReportPage({ params }: PageProps<"/research/[slug]">) {
  const { slug } = await params;
  const pub = getPublication(slug);
  if (!pub) notFound();
  const url = new URL(`/research/${pub.slug}`, siteUrl()).toString();
  const { sections, Body } = BODIES[pub.body];

  return (
    <article>
      <TrackEvent name="research_viewed" props={{ report: pub.slug }} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Report",
          headline: pub.title,
          abstract: pub.abstract,
          datePublished: pub.publishedAt,
          dateModified: pub.updatedAt,
          author: { "@type": "Organization", name: pub.author },
          publisher: { "@type": "Organization", name: site.name },
          url,
          isBasedOn: {
            "@type": "Dataset",
            name: `${pub.title}: aggregate tables`,
            description: pub.dataset.description,
            distribution: [
              {
                "@type": "DataDownload",
                encodingFormat: "text/csv",
                contentUrl: new URL(pub.dataset.csv, siteUrl()).toString(),
              },
              {
                "@type": "DataDownload",
                encodingFormat: "application/json",
                contentUrl: new URL(pub.dataset.json, siteUrl()).toString(),
              },
            ],
          },
        }}
      />
      <PageHeader
        breadcrumbs={[{ label: "Research", href: "/research" }, { label: pub.category }]}
        eyebrow={pub.category}
        title={pub.title}
        description={pub.abstract}
        meta={
          <>
            <span>Published {formatDate(pub.publishedAt)}</span>
            {pub.updatedAt !== pub.publishedAt && <span>Updated {formatDate(pub.updatedAt)}</span>}
            <span>{pub.author}</span>
            <span>
              {pub.dataset.observedAt
                ? `Data as of ${formatDate(pub.dataset.observedAt)}`
                : `Data: ${pub.dataset.source}`}
            </span>
            <DataClassBadge dataClass={pub.dataClass} />
          </>
        }
      />
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
        <aside className="hidden lg:block">
          <nav aria-label="In this report" className="sticky top-24 flex flex-col gap-1 text-sm">
            <p className="eyebrow mb-2 text-text-subtle">In this report</p>
            {sections.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="rounded-sm py-1 text-text-muted hover:text-text">
                {s.label}
              </a>
            ))}
          </nav>
        </aside>
        <div className="flex min-w-0 flex-col gap-12">
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-canvas-2 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {pub.dataset.pdf && (
                <a href={pub.dataset.pdf} download className={buttonStyles({ variant: "secondary", size: "sm" })}>
                  <Download aria-hidden /> Report (PDF)
                </a>
              )}
              <a href={pub.dataset.csv} download className={buttonStyles({ variant: "secondary", size: "sm" })}>
                <Download aria-hidden /> Dataset (CSV)
              </a>
              <a href={pub.dataset.json} download className={buttonStyles({ variant: "secondary", size: "sm" })}>
                <Download aria-hidden /> Dataset (JSON)
              </a>
              {pub.dataset.dashboard && (
                <a href={pub.dataset.dashboard} className={buttonStyles({ variant: "secondary", size: "sm" })}>
                  <LayoutDashboard aria-hidden /> Dashboard
                </a>
              )}
              {pub.dataset.code && (
                <a
                  href={pub.dataset.code}
                  rel="noopener noreferrer"
                  className={buttonStyles({ variant: "secondary", size: "sm" })}
                >
                  <Code aria-hidden /> Code
                </a>
              )}
            </div>
            <ShareLinks url={url} title={pub.title} />
          </div>

          <Body />

          <section aria-labelledby="related" className="border-t border-border pt-10">
            <h2 id="related" className="display-2 text-2xl">
              Go further
            </h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {pub.related.map((r) => (
                <li key={r.href}>
                  <Link
                    href={r.href}
                    className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 text-sm font-medium transition-colors hover:border-border-strong"
                  >
                    {r.label} <ArrowRight aria-hidden className="size-4 text-text-subtle" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="updates" className="rounded-lg border border-border bg-surface p-6">
            <h2 id="updates" className="text-lg font-semibold tracking-tight">
              Get the next report
            </h2>
            <p className="mt-1 mb-4 text-sm text-text-muted">
              We publish when we have something real to show, including our first controlled benchmark.
            </p>
            <SignupForm variant="compact" path={`/research/${pub.slug}`} idPrefix="report-updates" />
          </section>
        </div>
      </div>
    </article>
  );
}
