import { ChevronRight } from "lucide-react";
import Link from "next/link";

export type Crumb = { label: string; href?: string };

/** The last crumb is the current page and is never a link. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-text-muted">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex min-w-0 items-center gap-1">
              {last || !item.href ? (
                <span aria-current={last ? "page" : undefined} className="truncate text-text">
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} className="truncate hover:text-text">
                  {item.label}
                </Link>
              )}
              {!last && <ChevronRight aria-hidden className="size-3.5 shrink-0 text-text-subtle" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
