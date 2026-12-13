import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Breadcrumbs, type Crumb } from "./breadcrumbs";

type PageHeaderProps = {
  title: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  breadcrumbs?: Crumb[];
  /** Right-aligned actions on wide screens; stacked below on mobile. */
  actions?: ReactNode;
  /** Small metadata row (dates, versions, sources). */
  meta?: ReactNode;
  className?: string;
};

export function PageHeader({ title, eyebrow, description, breadcrumbs, actions, meta, className }: PageHeaderProps) {
  return (
    <div className={cn("border-b border-border", className)}>
      <div className="container-page py-10 md:py-14">
        {breadcrumbs && (
          <div className="mb-6">
            <Breadcrumbs items={breadcrumbs} />
          </div>
        )}
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-3xl">
            {eyebrow && <p className="eyebrow mb-3 text-accent-text">{eyebrow}</p>}
            <h1 className="text-3xl font-semibold tracking-tight text-balance md:text-4xl">{title}</h1>
            {description && <p className="mt-4 text-base leading-relaxed text-text-muted md:text-lg">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
        {meta && <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs text-text-subtle">{meta}</div>}
      </div>
    </div>
  );
}
