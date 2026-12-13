import { ExternalLink } from "lucide-react";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import type { RegistrySnapshot } from "@/content/registry-snapshot-schema";
import { formatDate, formatInt, percent } from "@/lib/format";

/** Real, source-attributed figures from the Official MCP Registry snapshot. */
export function RegistryFigures({ snapshot }: { snapshot: RegistrySnapshot }) {
  const t = snapshot.totals;
  const figures = [
    { value: formatInt(t.active), label: "active MCP servers listed" },
    { value: formatInt(t.namespaces), label: "publisher namespaces" },
    { value: `${percent(t.withRemote, t.active)}%`, label: "offer a remote endpoint" },
  ];
  return (
    <figure className="rounded-lg border border-border bg-canvas-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
        <span className="eyebrow text-text-muted">The MCP landscape today</span>
        <DataClassBadge dataClass="registry_metadata" />
      </figcaption>
      <dl className="divide-y divide-border">
        {figures.map((f) => (
          <div key={f.label} className="flex items-baseline justify-between gap-4 px-5 py-4">
            <dt className="text-sm text-text-muted">{f.label}</dt>
            <dd className="text-2xl font-semibold tracking-tight md:text-3xl">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-border px-5 py-3 text-xs leading-relaxed text-text-subtle">
        Source:{" "}
        <a
          href={snapshot.source.url}
          className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-2 hover:text-text"
          rel="noopener noreferrer"
          target="_blank"
        >
          {snapshot.source.name}
          <ExternalLink aria-hidden className="size-3" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        , latest versions, observed {formatDate(snapshot.observedAt)}. Listings are self-published and not
        quality-vetted.
      </p>
    </figure>
  );
}
