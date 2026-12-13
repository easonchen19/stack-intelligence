import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { capabilityHref, exploreHref, parseExploreParams } from "@/catalog/explore-params";
import { complementsOf, getCapability } from "@/catalog/taxonomy";
import { CatalogError, CatalogNotConfigured } from "@/components/explore/catalog-states";
import { ServerRow } from "@/components/explore/server-row";
import { ToolRow } from "@/components/explore/tool-row";
import { PageHeader } from "@/components/layout/page-header";
import { LoadingState, Notice } from "@/components/states/states";
import { buttonStyles } from "@/components/ui/button";
import { formatInt } from "@/lib/format";
import { capabilityTools, searchServers } from "@/server/catalog/queries";
import { isDatabaseConfigured } from "@/server/db/client";

export async function generateMetadata({ params }: PageProps<"/capabilities/[slug]">): Promise<Metadata> {
  const cap = getCapability((await params).slug);
  return cap
    ? {
        title: `${cap.name} · Capabilities`,
        description: cap.description,
        alternates: { canonical: capabilityHref(cap.slug) },
      }
    : { title: "Capability not found" };
}

async function Content({ slug }: { slug: string }) {
  await connection();
  if (!isDatabaseConfigured()) return <CatalogNotConfigured />;
  const params = parseExploreParams({ cap: slug });
  let data;
  try {
    const [servers, tools] = await Promise.all([searchServers(params), capabilityTools(slug)]);
    data = { servers, tools };
  } catch (err) {
    console.error("capability: query failed", err);
    return <CatalogError />;
  }
  const complements = complementsOf(slug)
    .map(getCapability)
    .filter((c) => c !== undefined);
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-10">
        <Notice tone="info" title="Functional similarity is not interchangeability">
          Implementations grouped here play the same role, but their inputs, coverage, quality, latency and cost can
          differ. Only controlled experiments can tell you whether one can replace another.
        </Notice>
        <section aria-labelledby="tools-heading" className="flex flex-col gap-4">
          <h2 id="tools-heading" className="text-lg font-semibold text-text">
            Observed tools ({formatInt(data.tools.length)})
          </h2>
          {data.tools.length === 0 ? (
            <p className="text-sm text-text-muted">
              We haven&apos;t observed a tool for this role yet. Tool lists come from tools/list discovery on approved
              endpoints only.
            </p>
          ) : (
            <div className="rounded-lg border border-border bg-surface px-4">
              {data.tools.map((t) => (
                <ToolRow
                  key={`${t.serverName}/${t.name}`}
                  tool={t}
                  note={t.method === "curated" ? "Reviewed mapping" : "Keyword match"}
                />
              ))}
            </div>
          )}
        </section>
        <section aria-labelledby="servers-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="servers-heading" className="text-lg font-semibold text-text">
              Servers matched ({formatInt(data.servers.total)})
            </h2>
            <Link href={exploreHref(params)} className="text-sm text-accent-text underline-offset-4 hover:underline">
              Browse all in Explore
            </Link>
          </div>
          <p className="text-sm text-text-muted">
            Matched by keywords in registry descriptions, so some matches will be wrong. Best documented first.
          </p>
          {data.servers.total > 0 && (
            <div className="rounded-lg border border-border bg-surface px-4">
              {data.servers.rows.slice(0, 8).map((s) => (
                <ServerRow key={s.name} server={s} />
              ))}
            </div>
          )}
        </section>
      </div>
      <aside className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 lg:sticky lg:top-20">
        <h2 className="eyebrow text-text-muted">Often composed with</h2>
        {complements.length === 0 ? (
          <p className="text-sm text-text-muted">No complementary roles defined yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {complements.map((c) => (
              <li key={c.slug}>
                <Link href={capabilityHref(c.slug)} className="text-sm text-text hover:text-accent-text">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-text-subtle">An editorial composition rule, not measured co-usage.</p>
      </aside>
    </div>
  );
}

async function CapabilityBody({ params }: { params: PageProps<"/capabilities/[slug]">["params"] }) {
  const { slug } = await params;
  const cap = getCapability(slug);
  if (!cap) notFound();
  return (
    <>
      <PageHeader
        eyebrow={cap.category}
        title={cap.name}
        description={cap.description}
        breadcrumbs={[
          { label: "Explore", href: "/explore" },
          { label: "Capabilities", href: "/capabilities" },
          { label: cap.name },
        ]}
        actions={
          <Link
            href={exploreHref(parseExploreParams({ cap: cap.slug }))}
            className={buttonStyles({ variant: "secondary", size: "sm" })}
          >
            Filter Explore by {cap.name.toLowerCase()}
          </Link>
        }
      />
      <div className="container-page py-10">
        <Suspense fallback={<LoadingState rows={5} label={`Loading ${cap.name}`} />}>
          <Content slug={cap.slug} />
        </Suspense>
      </div>
    </>
  );
}

export default function CapabilityPage({ params }: PageProps<"/capabilities/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="container-page py-12">
          <LoadingState rows={5} label="Loading capability" />
        </div>
      }
    >
      <CapabilityBody params={params} />
    </Suspense>
  );
}
