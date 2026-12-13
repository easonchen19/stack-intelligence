import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BlueprintCard } from "@/components/home/blueprint-card";
import { StatusTag } from "@/components/home/status-tag";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, LoadingState, UnavailableState } from "@/components/states/states";
import { buttonStyles } from "@/components/ui/button";
import { BLUEPRINTS, findExample } from "@/content/home";

export const metadata: Metadata = {
  title: "Stack Builder",
  description: "Turn an agent objective into a minimal, evidence-backed tool stack.",
  robots: { index: false, follow: true },
};

const MAX_INTENT = 500;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function Objective({ searchParams }: { searchParams: PageProps<"/builder">["searchParams"] }) {
  const params = await searchParams;
  const example = findExample(first(params.example));
  const intent = (first(params.intent)?.trim() || example?.intent || "").slice(0, MAX_INTENT);
  const blueprint = example ? BLUEPRINTS.find((b) => b.exampleId === example.id) : undefined;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
      <div className="flex flex-col gap-6">
        {intent ? (
          <section aria-labelledby="objective-heading" className="rounded-lg border border-border bg-surface p-5">
            <h2 id="objective-heading" className="eyebrow text-text-muted">
              Your objective
            </h2>
            <p className="mt-3 text-lg leading-relaxed text-text" data-testid="objective">
              {intent}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/#intent" className={buttonStyles({ variant: "secondary", size: "sm" })}>
                Edit objective
              </Link>
            </div>
          </section>
        ) : (
          <EmptyState
            title="Describe what your agent should do"
            description="Start from the homepage with a sentence or two about your agent's job."
            action={{ label: "Describe your agent", href: "/#intent" }}
          />
        )}
        {blueprint && example && (
          <section aria-labelledby="blueprint-heading">
            <h2 id="blueprint-heading" className="mb-3 text-sm font-medium text-text-muted">
              Capability blueprint for the example you picked
            </h2>
            <BlueprintCard blueprint={blueprint} example={example} linkToBuilder={false} />
          </section>
        )}
      </div>
      <UnavailableState
        title="Recommendations are not live yet"
        description="The Stack Builder will match your objective to real tools from the catalog, compare alternatives and show the evidence behind each choice. It is in development, and nothing on this page is an AI-generated recommendation."
        alternative={{ label: "Browse capability blueprints", href: "/#blueprints" }}
      />
    </div>
  );
}

export default function BuilderPage({ searchParams }: PageProps<"/builder">) {
  return (
    <>
      <PageHeader
        eyebrow="Stack Builder"
        title="Build your stack"
        description="From a plain-language objective to a minimal, compatible and explainable tool stack."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Stack Builder" }]}
        actions={<StatusTag status="in_development" />}
      />
      <div className="container-page py-10">
        <Suspense fallback={<LoadingState rows={2} label="Loading your objective" />}>
          <Objective searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
