import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type SectionProps = {
  id?: string;
  eyebrow?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: "canvas" | "raised";
};

export function Section({ id, eyebrow, title, description, children, className, tone = "canvas" }: SectionProps) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={title ? headingId : undefined}
      className={cn(
        "scroll-mt-20 py-14 md:py-20",
        tone === "raised" && "border-y border-border bg-canvas-2",
        className,
      )}
    >
      <div className="container-page">
        {(eyebrow || title || description) && (
          <div className="mb-8 max-w-2xl md:mb-10">
            {eyebrow && <p className="eyebrow mb-3 text-accent-text">{eyebrow}</p>}
            {title && (
              <h2 id={headingId} className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
                {title}
              </h2>
            )}
            {description && <p className="mt-3 text-base leading-relaxed text-text-muted">{description}</p>}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}
