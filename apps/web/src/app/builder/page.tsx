import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BlueprintCard } from "@/components/home/blueprint-card";
import { StatusTag } from "@/components/home/status-tag";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, LoadingState, UnavailableState } from "@/components/states/states";
import { buttonStyles } from "@/components/ui/button";
import { BLUEPRINTS, findExample } from "@/content/home";
import { capabilityHref, parseAdd, toolHref } from "@/catalog/explore-params";
import { getCapability } from "@/catalog/taxonomy";
import { getTool } from "@/server/catalog/queries";
import { isDatabaseConfigured } from "@/server/db/client";
import { connection } from "next/server";

export const metadata: Metadata = {
  title: "Stack Builder",
  description: "Turn an agent objective into a minimal, evidence-backed tool stack.",
  robots: { index: false, follow: true },
};

const MAX_INTENT = 500;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function StartingTool({ add }: { add: { server: string; tool: string } }) {
  await connection();
  if (!isDatabaseConfigured()) return null;
  let tool;
  try {
    tool = await getTool(add.server, add.tool);
  } catch (err) {
    console.error("builder: tool lookup failed", err);
    return null;
  }
  if (!tool) {
    return (
      <p className="rounded-lg border border-border bg-surface p-4 text-sm text-text-muted">
        We couldn&apos;t find that tool in the catalog. It may have been removed since you opened it.
      </p>
    );
  }
  return (
    <section
      aria-labelledby="starting-tool-heading"
      className="rounded-lg border border-border bg-surface p-5"
      data-testid="starting-tool"
    >
      <h2 id="starting-tool-heading" className="eyebrow text-text-muted">
        Starting tool
      </h2>
      <p className="mt-3 font-mono text-base text-text">
        <Link href={toolHref(tool.serverName, tool.name)} className="hover:text-accent-text">
          {tool.name}
        </Link>
      </p>
      <p className="mt-1 text-sm text-text-muted">
        from {tool.server.title ?? tool.serverName} · {tool.server.publisher.displayName}
      </p>
      {tool.capabilities.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {tool.capabilities.map((c) => (
            <li key={c.capability}>
              <Link
                href={capabilityHref(c.capability)}
                className="rounded-md border border-border px-2 py-0.5 text-xs text-text-muted hover:text-text"
              >
                {getCapability(c.capability)?.name ?? c.capability}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-text-subtle">
        Not saved. Composing the rest of the stack around it arrives with the Stack Builder.
      </p>
    </section>
  );
}

async function Objective({ searchParams }: { searchParams: PageProps<"/builder">["searchParams"] }) {
  const params = await searchParams;
  const example = findExample(first(params.example));
  const intent = (first(params.intent)?.trim() || example?.intent || "").slice(0, MAX_INTENT);
  const blueprint = example ? BLUEPRINTS.find((b) => b.exampleId === example.id) : undefined;
  const add = parseAdd(first(params.add));

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
      <div className="flex flex-col gap-6">
        {add && <StartingTool add={add} />}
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
        ) : add ? null : (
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
