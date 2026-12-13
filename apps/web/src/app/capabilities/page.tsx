import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { capabilityHref } from "@/catalog/explore-params";
import { CAPABILITIES, type CapabilityCategory } from "@/catalog/taxonomy";
import { CatalogError, CatalogNotConfigured } from "@/components/explore/catalog-states";
import { PageHeader } from "@/components/layout/page-header";
import { LoadingState } from "@/components/states/states";
import { formatInt } from "@/lib/format";
import { listCapabilityStats } from "@/server/catalog/queries";
import type { CapabilityStats } from "@/server/catalog/types";
import { isDatabaseConfigured } from "@/server/db/client";

export const metadata: Metadata = {
  title: "Capabilities",
  description: "The functional roles MCP tools play in an agent stack, with the servers and tools that implement each.",
  alternates: { canonical: "/capabilities" },
};

async function Grid() {
  await connection();
  if (!isDatabaseConfigured()) return <CatalogNotConfigured />;
  let stats: CapabilityStats[];
  try {
    stats = await listCapabilityStats();
  } catch (err) {
    console.error("capabilities: query failed", err);
    return <CatalogError />;
  }
  const categories = [...new Set(CAPABILITIES.map((c) => c.category))] as CapabilityCategory[];
  return (
    <div className="flex flex-col gap-10">
      {categories.map((category) => (
        <section key={category} aria-labelledby={`cat-${category}`}>
          <h2 id={`cat-${category}`} className="eyebrow mb-3 text-text-muted">
            {category}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stats
              .filter((s) => s.category === category)
              .map((s) => (
                <li key={s.slug}>
                  <Link
                    href={capabilityHref(s.slug)}
                    className="flex h-full flex-col gap-2 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-strong"
                  >
                    <span className="font-medium text-text">{s.name}</span>
                    <span className="text-sm leading-relaxed text-text-muted">{s.description}</span>
                    <span className="mt-auto flex gap-4 pt-2 font-mono text-2xs text-text-subtle tabular">
                      <span>{formatInt(s.serverCount)} servers matched</span>
                      <span>{formatInt(s.toolCount)} tools observed</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function CapabilitiesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Capabilities"
        title="What tools can do for an agent"
        description="Normalized roles such as web search, content extraction or storage. Servers are matched by keywords in their registry descriptions; tools are mapped from their observed definitions."
        breadcrumbs={[{ label: "Explore", href: "/explore" }, { label: "Capabilities" }]}
      />
      <div className="container-page py-10">
        <Suspense fallback={<LoadingState rows={6} label="Loading capabilities" />}>
          <Grid />
        </Suspense>
      </div>
    </>
  );
}
