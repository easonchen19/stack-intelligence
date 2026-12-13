import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Scrolls horizontally inside its own box so wide tables never overflow the page. */
export function Table({ className, caption, children, ...props }: ComponentProps<"table"> & { caption: string }) {
  return (
    <div
      className="relative w-full overflow-x-auto rounded-lg border border-border bg-surface"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className={cn("w-full border-collapse text-left text-sm", className)} {...props}>
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function THead({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("border-b border-border bg-canvas-2", className)} {...props} />;
}

export function TBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody className={cn("divide-y divide-border", className)} {...props} />;
}

export function TR({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("transition-colors hover:bg-surface-2/60", className)} {...props} />;
}

export function TH({ className, numeric, ...props }: ComponentProps<"th"> & { numeric?: boolean }) {
  return (
    <th
      scope="col"
      className={cn(
        "h-10 whitespace-nowrap px-4 font-mono text-2xs font-medium uppercase tracking-wider text-text-muted",
        numeric && "text-right",
        className,
      )}
      {...props}
    />
  );
}

export function TD({ className, numeric, ...props }: ComponentProps<"td"> & { numeric?: boolean }) {
  return (
    <td className={cn("px-4 py-3 align-middle", numeric && "text-right font-mono tabular", className)} {...props} />
  );
}

type SortDirection = "ascending" | "descending" | "none";

/**
 * Sortable column header. Sorting is URL state: `href` points at the same page
 * with the next sort applied, so it works without client JavaScript.
 */
export function SortableTH({
  href,
  direction,
  numeric,
  children,
}: {
  href: string;
  direction: SortDirection;
  numeric?: boolean;
  children: ReactNode;
}) {
  const Icon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ArrowUpDown;
  return (
    <TH numeric={numeric} aria-sort={direction}>
      <Link
        href={href}
        scroll={false}
        className={cn(
          "inline-flex items-center gap-1 hover:text-text",
          direction !== "none" && "text-text",
          numeric && "flex-row-reverse",
        )}
      >
        {children}
        <Icon aria-hidden className={cn("size-3", direction === "none" && "opacity-50")} />
      </Link>
    </TH>
  );
}
