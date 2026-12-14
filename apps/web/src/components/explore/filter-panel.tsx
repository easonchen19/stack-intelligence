import Link from "next/link";
import type { ReactNode } from "react";
import { exploreHref, type ExploreParams } from "@/catalog/explore-params";
import { CAPABILITIES } from "@/catalog/taxonomy";
import { cn } from "@/lib/cn";
import { formatInt } from "@/lib/format";

/**
 * Explore filters. Every option is a link to the URL with that filter applied,
 * so filtering is shareable, back-button friendly and works without JavaScript.
 */

function Option({
  href,
  selected,
  children,
  count,
}: {
  href: string;
  selected: boolean;
  children: ReactNode;
  count?: number;
}) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-sm transition-colors",
          selected ? "bg-accent-soft font-medium text-text" : "text-text-muted hover:bg-surface-2 hover:text-text",
        )}
      >
        <span className="min-w-0 truncate">{children}</span>
        {count !== undefined && <span className="font-mono text-2xs text-text-subtle tabular">{formatInt(count)}</span>}
      </Link>
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h2 className="eyebrow px-2.5 text-text-subtle">{title}</h2>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </div>
  );
}

export function FilterPanel({ params, facets }: { params: ExploreParams; facets: Record<string, number> | null }) {
  const servers = params.view === "servers";
  const capabilities = facets
    ? [...CAPABILITIES].sort((a, b) => (facets[b.slug] ?? 0) - (facets[a.slug] ?? 0))
    : CAPABILITIES;
  return (
    <nav aria-label="Filters" className="flex flex-col gap-6">
      {servers && (
        <>
          <Group title="Connection">
            <Option href={exploreHref(params, { conn: null })} selected={!params.conn}>
              Any
            </Option>
            <Option href={exploreHref(params, { conn: "remote" })} selected={params.conn === "remote"}>
              Remote endpoint
            </Option>
            <Option href={exploreHref(params, { conn: "local" })} selected={params.conn === "local"}>
              Local package only
            </Option>
          </Group>
          <Group title="Credentials">
            <Option href={exploreHref(params, { creds: null })} selected={!params.creds}>
              Any
            </Option>
            <Option href={exploreHref(params, { creds: "none" })} selected={params.creds === "none"}>
              None declared
            </Option>
            <Option href={exploreHref(params, { creds: "declared" })} selected={params.creds === "declared"}>
              Declared
            </Option>
          </Group>
          <Group title="Publisher">
            <Option href={exploreHref(params, { pub: null })} selected={!params.pub}>
              Any
            </Option>
            <Option href={exploreHref(params, { pub: "domain" })} selected={params.pub === "domain"}>
              Domain-verified
            </Option>
            <Option href={exploreHref(params, { pub: "github" })} selected={params.pub === "github"}>
              GitHub account
            </Option>
          </Group>
          <Group title="Evidence">
            <Option href={exploreHref(params, { observed: !params.observed })} selected={params.observed}>
              Tools observed
            </Option>
            <Option href={exploreHref(params, { deprecated: !params.deprecated })} selected={params.deprecated}>
              Include deprecated
            </Option>
          </Group>
        </>
      )}
      <Group title="Capability">
        <Option href={exploreHref(params, { cap: null })} selected={!params.cap}>
          All capabilities
        </Option>
        {capabilities.map((c) => (
          <Option
            key={c.slug}
            href={exploreHref(params, { cap: c.slug })}
            selected={params.cap === c.slug}
            count={servers && facets ? (facets[c.slug] ?? 0) : undefined}
          >
            {c.name}
          </Option>
        ))}
      </Group>
    </nav>
  );
}
