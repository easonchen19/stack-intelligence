import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SlidersHorizontal } from "lucide-react";
import {
  activeFilterCount,
  exploreHref,
  MAX_PAGE,
  parseExploreParams,
  type ExploreParams,
} from "@/catalog/explore-params";
import { getCapability } from "@/catalog/taxonomy";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import { CatalogError, CatalogNotConfigured } from "@/components/explore/catalog-states";
import { FilterPanel } from "@/components/explore/filter-panel";
import { Pagination } from "@/components/explore/pagination";
import { ServerRow } from "@/components/explore/server-row";
import { ToolRow } from "@/components/explore/tool-row";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, LoadingState } from "@/components/states/states";
import { buttonStyles } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { cn } from "@/lib/cn";
import { formatDate, formatInt } from "@/lib/format";
import { isDatabaseConfigured } from "@/server/db/client";
import { capabilityFacets, catalogStatus, searchServers, searchTools } from "@/server/catalog/queries";

export const metadata: Metadata = {
  title: "Explore MCP servers and tools",
  description:
    "Search every server in the Official MCP Registry by capability, connection type and publisher, with tools observed directly through tools/list.",
  alternates: { canonical: "/explore" },
};

const SORTS = [
  { id: "documented", label: "Best documented" },
  { id: "updated", label: "Recently updated" },
  { id: "name", label: "Name" },
] as const;

function SearchBar({ params }: { params: ExploreParams }) {
  return (
    <form action="/explore" method="get" role="search" className="flex gap-2">
      {params.view === "tools" && <input type="hidden" name="view" value="tools" />}
      {params.cap && <input type="hidden" name="cap" value={params.cap} />}
      {params.ns && <input type="hidden" name="ns" value={params.ns} />}
      <SearchInput
        name="q"
        label={params.view === "tools" ? "Search tools" : "Search servers"}
        defaultValue={params.q}
        maxLength={120}
        placeholder={
          params.view === "tools"
            ? "Search tools, e.g. search, scrape, schema"
            : "Search by name, provider or task, e.g. web search"
        }
        className="flex-1"
      />
      <button type="submit" className={buttonStyles({ variant: "primary" })}>
        Search
      </button>
    </form>
  );
}

function ViewTabs({ params, counts }: { params: ExploreParams; counts: { servers: number; tools: number } }) {
  const tabs = [
    { view: "servers" as const, label: "Servers", count: counts.servers },
    { view: "tools" as const, label: "Tools", count: counts.tools },
  ];
  return (
    <nav aria-label="Catalog view" className="flex gap-1 border-b border-border">
      {tabs.map((t) => {
        const active = params.view === t.view;
        return (
          <Link
            key={t.view}
            href={exploreHref({ ...params, cap: params.cap, ns: params.ns }, { view: t.view })}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex h-10 items-center gap-2 border-b-2 px-3 text-sm transition-colors",
              active ? "border-accent-text text-text" : "border-transparent text-text-muted hover:text-text",
            )}
          >
            {t.label}
            <span className="font-mono text-2xs text-text-subtle tabular">{formatInt(t.count)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

async function CatalogMeta() {
  await connection();
  if (!isDatabaseConfigured()) return null;
  let status;
  try {
    status = await catalogStatus();
  } catch {
    return null;
  }
  return (
    <>
      <DataClassBadge dataClass="registry_metadata" />
      {status.registry && <span>Registry observed {formatDate(status.registry.finishedAt)}</span>}
      <span>{formatInt(status.activeServers)} active servers</span>
      <span>
        {formatInt(status.tools)} tools observed on {formatInt(status.toolServers)}{" "}
        {status.toolServers === 1 ? "server" : "servers"}
      </span>
    </>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/explore">["searchParams"] }) {
  await connection();
  const params = parseExploreParams(await searchParams);
  if (!isDatabaseConfigured()) return <CatalogNotConfigured />;

  let data;
  try {
    const serverParams = { ...params, view: "servers" as const };
    const toolParams = { ...params, view: "tools" as const };
    const [servers, tools, facets] = await Promise.all([
      searchServers(params.view === "servers" ? params : { ...serverParams, page: 1 }),
      searchTools(params.view === "tools" ? params : { ...toolParams, page: 1 }),
      params.view === "servers" ? capabilityFacets(params) : Promise.resolve(null),
    ]);
    data = { servers, tools, facets };
  } catch (err) {
    console.error("explore: catalog query failed", err);
    return <CatalogError />;
  }

  const result = params.view === "servers" ? data.servers : data.tools;
  const noun = params.view === "servers" ? "servers" : "tools";
  const from = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.page * result.pageSize, result.total);
  const filters = activeFilterCount(params);
  const capability = params.cap ? getCapability(params.cap) : null;

  return (
    <div className="flex flex-col gap-6">
      <SearchBar params={params} />
      <ViewTabs params={params} counts={{ servers: data.servers.total, tools: data.tools.total }} />
      <div className="grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <FilterPanel params={params} facets={data.facets} />
        </aside>
        <details className="rounded-lg border border-border bg-surface lg:hidden">
          <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium text-text">
            <SlidersHorizontal aria-hidden className="size-4 text-text-subtle" />
            Filters{filters > 0 ? ` (${filters})` : ""}
          </summary>
          <div className="border-t border-border p-3">
            <FilterPanel params={params} facets={data.facets} />
          </div>
        </details>

        <section aria-labelledby="results-heading" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="results-heading" className="text-sm text-text-muted" aria-live="polite" data-testid="results-count">
              {result.total === 0 ? (
                `No ${noun} found`
              ) : (
                <>
                  <span className="tabular">
                    {formatInt(from)}–{formatInt(to)}
                  </span>{" "}
                  of <span className="font-medium text-text tabular">{formatInt(result.total)}</span> {noun}
                  {capability && <> · {capability.name}</>}
                  {params.ns && (
                    <>
                      {" "}
                      · <span className="font-mono">{params.ns}</span>
                    </>
                  )}
                </>
              )}
            </h2>
            {params.view === "servers" && !params.q && (
              <nav aria-label="Sort" className="flex items-center gap-1 text-xs">
                <span className="mr-1 text-text-subtle">Sort</span>
                {SORTS.map((s) => (
                  <Link
                    key={s.id}
                    href={exploreHref(params, { sort: s.id })}
                    scroll={false}
                    aria-current={params.sort === s.id ? "true" : undefined}
                    className={cn(
                      "rounded-md px-2 py-1 transition-colors",
                      params.sort === s.id ? "bg-surface-2 font-medium text-text" : "text-text-muted hover:text-text",
                    )}
                  >
                    {s.label}
                  </Link>
                ))}
              </nav>
            )}
          </div>
          {params.view === "servers" && params.sort === "documented" && !params.q && (
            <p className="mb-2 text-xs text-text-subtle">
              Servers with observed tools first, then by registry metadata completeness. This is not a quality ranking.
            </p>
          )}

          {result.total === 0 ? (
            <EmptyState
              title={`No ${noun} match these filters`}
              description={
                params.view === "tools"
                  ? "We only list tools we've observed directly through tools/list on approved endpoints, so this view is intentionally small for now."
                  : "Try a broader search or remove a filter."
              }
              action={
                filters > 0 || params.q
                  ? {
                      label: "Clear search and filters",
                      href: exploreHref(parseExploreParams({}), { view: params.view }),
                    }
                  : undefined
              }
            />
          ) : (
            <div className="rounded-lg border border-border bg-surface px-4">
              {params.view === "servers"
                ? data.servers.rows.map((s) => <ServerRow key={s.name} server={s} />)
                : data.tools.rows.map((t) => <ToolRow key={`${t.serverName}/${t.name}`} tool={t} />)}
            </div>
          )}
          <Pagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.total}
            maxPage={MAX_PAGE}
            hrefFor={(page) => exploreHref(params, { page })}
          />
        </section>
      </div>
    </div>
  );
}

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <>
      <PageHeader
        eyebrow="Explore"
        title="MCP servers and tools"
        description="Every server listed in the Official MCP Registry, plus the tools we've observed directly. Filter by capability, connection type and publisher, then open any server for its provenance."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Explore" }]}
        meta={
          <Suspense fallback={null}>
            <CatalogMeta />
          </Suspense>
        }
      />
      <div className="container-page py-8">
        <Suspense fallback={<LoadingState rows={6} label="Loading the catalog" />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
