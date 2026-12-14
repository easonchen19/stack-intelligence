import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type FeatureRowProps = {
  id?: string;
  kicker?: string;
  title: ReactNode;
  body: ReactNode;
  link?: { label: string; href: string };
  extra?: ReactNode;
  panel: ReactNode;
  /** Put the panel on the left on wide screens. */
  reverse?: boolean;
};

/** Text + product-UI panel, alternating sides. One idea per row. */
export function FeatureRow({ id, kicker, title, body, link, extra, panel, reverse }: FeatureRowProps) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-20 py-20 md:py-28">
      <div className="container-page grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div className={cn("max-w-xl", reverse && "lg:order-2")}>
          {kicker && (
            <p className="mb-4 flex items-center gap-2 text-sm font-medium text-accent-text">
              <span aria-hidden className="size-1.5 rounded-full bg-accent" />
              {kicker}
            </p>
          )}
          <h2 id={headingId} className="display-2 text-3xl text-balance md:text-[2.5rem]">
            {title}
          </h2>
          <div className="mt-5 text-lg leading-relaxed text-text-muted">{body}</div>
          {extra && <div className="mt-6">{extra}</div>}
          {link && (
            <Link
              href={link.href}
              className="mt-7 inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text"
            >
              {link.label} <ArrowRight aria-hidden className="size-4" />
            </Link>
          )}
        </div>
        <div className={cn("reveal min-w-0", reverse && "lg:order-1")}>{panel}</div>
      </div>
    </section>
  );
}

/** A product-UI panel: white card, hairline border, header row, no shadow. */
export function UiPanel({
  title,
  meta,
  footer,
  children,
  className,
}: {
  title: ReactNode;
  meta?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-border bg-surface", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5 text-sm">
        <span className="font-medium text-text">{title}</span>
        {meta && <span className="shrink-0 whitespace-nowrap text-text-subtle">{meta}</span>}
      </div>
      <div className="px-5 py-4">{children}</div>
      {footer && (
        <div className="border-t border-border px-5 py-3 text-xs leading-relaxed text-text-subtle">{footer}</div>
      )}
    </div>
  );
}

/** A visual on/off switch inside preview panels. Not interactive by design. */
export function PreviewSwitch({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      role="img"
      aria-label={`${label}: ${on ? "on" : "off"}`}
      className={cn(
        "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors",
        on ? "bg-accent" : "bg-border-strong/40",
      )}
    >
      <span className={cn("absolute size-5 rounded-full bg-white shadow-sm", on ? "left-[18px]" : "left-0.5")} />
    </span>
  );
}
