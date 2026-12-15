import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Download, Pencil } from "lucide-react";
import { serverHref, toolHref } from "@/catalog/explore-params";
import { getCapability } from "@/catalog/taxonomy";
import { exportProps } from "@/builder/mixpanel";
import { TrackedDownload } from "@/components/analytics/mixpanel";
import { CopyButton } from "@/components/code/copy-button";
import { EvidenceBadge } from "@/components/evidence/evidence-badge";
import { CatalogNotConfigured } from "@/components/explore/catalog-states";
import { PageHeader } from "@/components/layout/page-header";
import { LoadingState, Notice } from "@/components/states/states";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { site, siteUrl } from "@/lib/site";
import { editCookieName, getStack, serverTitles } from "@/server/builder/stacks";
import { isDatabaseConfigured } from "@/server/db/client";

export const metadata: Metadata = {
  title: "Saved stack",
  description: `A saved ${site.name} stack manifest.`,
  // User-created pages: reachable by link, never indexed.
  robots: { index: false, follow: false },
};

const capName = (slug: string) => getCapability(slug)?.name ?? slug;

async function StackDetail({ params, searchParams }: PageProps<"/stacks/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  await connection();
  if (!isDatabaseConfigured()) return <CatalogNotConfigured />;
  const stack = await getStack(id);
  if (!stack) notFound();
  const m = stack.manifest;
  const titles = await serverTitles(m.servers.map((s) => s.serverId));
  const canEdit = Boolean((await cookies()).get(editCookieName(id)));
  const saved = typeof query.saved === "string";
  const url = new URL(`/stacks/${id}`, siteUrl()).toString();
  const uncovered = m.coverage?.uncovered ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Saved stack"
        title={m.name}
        description={m.objective}
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Stacks", href: "/stacks" }, { label: m.name }]}
        actions={<EvidenceBadge level="candidate" />}
        meta={
          <span className="font-mono text-xs text-text-subtle" data-testid="stack-meta">
            {m.id} · revision {m.revision} · updated {stack.updatedAt.slice(0, 10)}
          </span>
        }
      />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {saved && (
            <Notice tone="info" title="Stack saved">
              <span data-testid="saved-notice">
                Anyone with this link can view it. {canEdit ? "This browser can edit it." : ""}
              </span>
            </Notice>
          )}
          {uncovered.length > 0 && (
            <Notice tone="warning" title="Missing capabilities">
              Nothing in this stack covers {uncovered.map(capName).join(", ")}.
            </Notice>
          )}
          <section aria-labelledby="servers-heading">
            <h2 id="servers-heading" className="text-lg font-semibold tracking-tight">
              Servers · {m.servers.length}
            </h2>
            <ul className="mt-4 flex flex-col gap-3" data-testid="saved-servers">
              {m.servers.map((s) => (
                <li key={s.serverId} className="rounded-lg border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link href={serverHref(s.serverId)} className="font-medium text-text hover:text-accent-text">
                      {titles.get(s.serverId) ?? s.serverId}
                    </Link>
                    <span className="font-mono text-xs text-text-subtle">
                      {s.serverId} · v{s.serverVersion ?? "latest"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-text-muted">
                    Covers {s.covers.map(capName).join(", ") || "nothing requested"}
                  </p>
                  <div className="mt-3 text-sm">
                    {s.toolSelection === "explicit" ? (
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="text-text-subtle">Tools:</span>
                        {s.selectedTools.map((t) => (
                          <Link
                            key={t}
                            href={toolHref(s.serverId, t)}
                            className="font-mono text-xs text-text hover:text-accent-text"
                          >
                            {t}
                          </Link>
                        ))}
                      </p>
                    ) : (
                      <p className="text-xs text-text-subtle">
                        Tools pending discovery: nothing is exposed until the server&apos;s tools are listed and chosen.
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="claims-heading">
            <h2 id="claims-heading" className="text-lg font-semibold tracking-tight">
              Evidence
            </h2>
            <ul className="mt-4 flex flex-col gap-2 text-sm" data-testid="claims">
              {m.evidence.map((c, i) => (
                <li
                  key={i}
                  className="flex flex-col gap-1 rounded-md border border-border bg-surface px-3 py-2 sm:flex-row sm:items-start sm:gap-3"
                >
                  <EvidenceBadge level={c.level} className="shrink-0" />
                  <span className="text-text-muted">{c.statement}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-text-subtle">
              Every claim is capability-based. None of these servers has been benchmark-tested by {site.name} Lab yet.
            </p>
          </section>
        </div>

        <aside className="flex flex-col gap-5" aria-label="Stack actions">
          <section className="rounded-lg border border-border bg-surface p-4" aria-labelledby="share-heading">
            <h2 id="share-heading" className="text-sm font-semibold">
              Share and export
            </h2>
            <div className="mt-3 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded border border-border bg-surface-2 px-2 py-1 font-mono text-xs">
                {url}
              </code>
              <CopyButton value={url} label="Copy link" />
            </div>
            <div className="mt-3 flex flex-col gap-2">
              <TrackedDownload
                href={`/api/stacks/${id}/manifest`}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
                event={{ name: "stack_exported_or_ready_for_benchmark", props: exportProps(m.evidence) }}
              >
                <Download aria-hidden className="size-4" /> Download manifest (JSON)
              </TrackedDownload>
              <Link
                href={`/builder?${stack.builderQuery}${canEdit ? `&stack=${id}` : ""}`}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                <Pencil aria-hidden className="size-4" />{" "}
                {canEdit ? "Edit in the builder" : "Open a copy in the builder"}
              </Link>
            </div>
          </section>
          <section className="rounded-lg border border-border bg-surface p-4" aria-labelledby="connect-heading">
            <div className="flex items-center justify-between gap-2">
              <h2 id="connect-heading" className="text-sm font-semibold">
                Connect
              </h2>
              <Badge tone="outline">In development</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-text-muted" data-testid="connect-status">
              The Stack Gateway isn&apos;t live yet, so this stack can&apos;t be connected to an agent today. When it
              is, the gateway reads this manifest and exposes only the selected tools, read-only by default.
            </p>
          </section>
          <section
            className="rounded-lg border border-border bg-surface p-4 text-xs text-text-subtle"
            aria-labelledby="perm-heading"
          >
            <h2 id="perm-heading" className="text-sm font-semibold text-text">
              Permissions
            </h2>
            <p className="mt-2">Write tools: {m.permissions.allowWriteTools ? "allowed" : "off"}</p>
            <p className="mt-1">
              Generated by {m.generatedBy?.engine ?? "the builder"} (
              {m.generatedBy?.decomposition === "llm" ? "LLM" : "rule"}-read objective)
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}

export default function StackPage(props: PageProps<"/stacks/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="container-page py-10">
          <LoadingState rows={3} label="Loading stack" />
        </div>
      }
    >
      <StackDetail {...props} />
    </Suspense>
  );
}
