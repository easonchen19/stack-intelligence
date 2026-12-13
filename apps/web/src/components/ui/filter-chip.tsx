import Link from "next/link";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type FilterChipProps = {
  /** URL with the filter toggled. Filters are URL state, so chips are links. */
  href: string;
  selected: boolean;
  count?: number;
  children: ReactNode;
};

/**
 * A toggleable filter. Rendered as a link to the URL with this filter toggled,
 * so filtering works without client JavaScript and is shareable.
 */
export function FilterChip({ href, selected, count, children }: FilterChipProps) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm transition-colors",
        selected
          ? "border-accent-text/50 bg-accent-soft text-text"
          : "border-border bg-surface text-text-muted hover:border-border-strong hover:text-text",
      )}
    >
      {selected && <Check aria-hidden className="size-3.5 text-accent-text" />}
      {children}
      {count !== undefined && <span className="font-mono text-2xs text-text-subtle tabular">{count}</span>}
      <span className="sr-only">{selected ? "(selected, activate to remove)" : "(activate to filter)"}</span>
    </Link>
  );
}
