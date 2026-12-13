import Link from "next/link";
import { capabilityHref, serverHref, toolHref } from "@/catalog/explore-params";
import { getCapability } from "@/catalog/taxonomy";
import { Badge } from "@/components/ui/badge";
import type { ToolSummary } from "@/server/catalog/types";

export function ToolRow({ tool, note }: { tool: ToolSummary; note?: string }) {
  return (
    <article
      className="relative flex flex-col gap-2 border-b border-border px-1 py-4 last:border-b-0"
      data-testid="tool-row"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-mono text-sm font-medium text-text">
          <Link
            href={toolHref(tool.serverName, tool.name)}
            className="after:absolute after:inset-0 hover:text-accent-text"
          >
            {tool.name}
          </Link>
        </h3>
        <Link
          href={serverHref(tool.serverName)}
          className="relative z-10 truncate font-mono text-2xs text-text-subtle hover:text-text"
        >
          {tool.serverName}
        </Link>
      </div>
      {tool.description && (
        <p className="line-clamp-2 text-sm leading-relaxed text-text-muted">{summary(tool.description)}</p>
      )}
      <div className="relative z-10 flex flex-wrap items-center gap-1.5">
        {tool.readOnlyHint === true && <Badge tone="outline">Read-only hint</Badge>}
        {note && <Badge tone="neutral">{note}</Badge>}
        {tool.capabilities.slice(0, 3).map((slug) => (
          <Link
            key={slug}
            href={capabilityHref(slug)}
            className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-2xs text-text-muted hover:border-border-strong hover:text-text"
          >
            {getCapability(slug)?.name ?? slug}
          </Link>
        ))}
      </div>
    </article>
  );
}

/** First paragraph, whitespace collapsed: list rows show a summary, the tool page shows everything. */
export function summary(description: string): string {
  return (description.trim().split(/\n\s*\n/)[0] ?? "").replace(/\s+/g, " ");
}
