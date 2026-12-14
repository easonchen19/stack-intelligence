import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { parseBuilderState, builderHref } from "@/builder/state";
import { getCapability } from "@/catalog/taxonomy";
import { EvidenceBadge } from "@/components/evidence/evidence-badge";
import { CatalogError, CatalogNotConfigured } from "@/components/explore/catalog-states";
import { PageHeader } from "@/components/layout/page-header";
import { LoadingState } from "@/components/states/states";
import { buttonStyles } from "@/components/ui/button";
import { EXAMPLE_TASKS } from "@/content/home";
import { recommend } from "@/server/builder/recommend";
import { listStacksByIds } from "@/server/builder/stacks";
import { isDatabaseConfigured } from "@/server/db/client";

export const metadata: Metadata = {
  title: "Stacks",
  description:
    "Starter stacks for common agent jobs, composed live from the MCP catalog with the evidence behind every server.",
  alternates: { canonical: "/stacks" },
};

async function SavedStacks() {
  const jar = await cookies();
  const ids = jar
    .getAll()
    .map((c) => c.name.match(/^si_edit_(stk_[a-z0-9]{8,40})$/)?.[1])
    .filter((id): id is string => Boolean(id))
    .slice(0, 20);
  if (ids.length === 0) return null;
  const stacks = await listStacksByIds(ids);
  if (stacks.length === 0) return null;
  return (
    <section aria-labelledby="saved-heading" className="mb-12">
      <h2 id="saved-heading" className="text-lg font-semibold tracking-tight">
        Saved in this browser
      </h2>
      <ul className="mt-4 grid gap-3 md:grid-cols-2" data-testid="saved-stacks">
        {stacks.map((s) => (
          <li key={s.id}>
            <Link
              href={`/stacks/${s.id}`}
              className="block rounded-lg border border-border bg-surface p-4 hover:border-border-strong"
            >
              <p className="font-medium text-text">{s.name}</p>
              <p className="mt-1 text-xs text-text-subtle">
                {s.servers} server{s.servers === 1 ? "" : "s"} · revision {s.revision} · saved{" "}
                {new Date(s.updatedAt).toISOString().slice(0, 10)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function StarterStacks() {
  await connection();
  if (!isDatabaseConfigured()) return <CatalogNotConfigured />;
  let results;
  try {
    results = await Promise.all(
      EXAMPLE_TASKS.map(async (task) => ({ task, rec: await recommend(parseBuilderState({ intent: task.intent })) })),
    );
  } catch (err) {
    console.error("stacks: recommendation failed", err);
    return <CatalogError />;
  }
  return (
    <>
      <SavedStacks />
      <section aria-labelledby="starter-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="starter-heading" className="text-lg font-semibold tracking-tight">
              Starter stacks
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-text-muted">
              Composed live from the catalog for common agent jobs. They are candidates: capability-based compositions,
              not benchmark results.
            </p>
          </div>
          <EvidenceBadge level="candidate" />
        </div>
        <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="starter-stacks">
          {results.map(({ task, rec }) => {
            const covered = rec.coverage.filter((c) => c.coveredBy).length;
            return (
              <li
                key={task.id}
                className="flex flex-col rounded-lg border border-border bg-surface p-5"
                data-testid="starter-stack"
              >
                <h3 className="font-semibold tracking-tight text-text">{task.label}</h3>
                <p className="mt-1 text-sm leading-relaxed text-text-muted">{task.intent}</p>
                <p className="mt-4 font-mono text-xs tabular text-text-subtle">
                  {covered}/{rec.coverage.length} capabilities covered
                </p>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                  {rec.picks.map((p) => (
                    <li key={p.server.name} className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-text">{p.server.title ?? p.server.name}</span>
                      <span className="text-xs text-text-subtle">
                        {p.covers.map((m) => getCapability(m.capability)?.name ?? m.capability).join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-5">
                  <Link
                    href={builderHref(parseBuilderState({ intent: task.intent }))}
                    className={buttonStyles({ variant: "secondary", size: "sm" })}
                  >
                    Customize in the builder<span className="sr-only">: {task.label}</span>
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

export default function StacksPage() {
  return (
    <>
      <PageHeader
        eyebrow="Stacks"
        title="Stacks for common agent jobs"
        description="Each stack is the fewest real MCP servers that cover a job's capabilities. Open one to swap providers, pick tools and save your own."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Stacks" }]}
      />
      <div className="container-page py-10">
        <Suspense fallback={<LoadingState rows={3} label="Composing starter stacks" />}>
          <StarterStacks />
        </Suspense>
      </div>
    </>
  );
}
