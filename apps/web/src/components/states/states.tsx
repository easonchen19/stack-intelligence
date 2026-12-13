import { AlertTriangle, Clock, Info, Inbox, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

type StateProps = { title: ReactNode; description?: ReactNode; className?: string };

function StateShell({
  icon,
  title,
  description,
  children,
  className,
  role,
}: StateProps & { icon: ReactNode; children?: ReactNode; role?: "alert" | "status" }) {
  return (
    <div
      role={role}
      className={cn(
        "flex flex-col items-center rounded-lg border border-dashed border-border px-6 py-12 text-center",
        className,
      )}
    >
      <div className="flex size-10 items-center justify-center rounded-md border border-border bg-surface text-text-muted [&_svg]:size-5">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold tracking-tight">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-text-muted">{description}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/** Nothing matches, or nothing exists yet. Optionally offers one real next step. */
export function EmptyState({ action, ...props }: StateProps & { action?: { label: string; href: string } }) {
  return (
    <StateShell icon={<Inbox aria-hidden />} {...props}>
      {action && (
        <Link href={action.href} className={buttonStyles({ variant: "secondary", size: "sm" })}>
          {action.label}
        </Link>
      )}
    </StateShell>
  );
}

/** Something failed. Never replaced by mock data. */
export function ErrorState({ onRetry, ...props }: StateProps & { onRetry?: () => void }) {
  return (
    <StateShell icon={<AlertTriangle aria-hidden className="text-danger" />} role="alert" {...props}>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCcw aria-hidden />
          Try again
        </Button>
      )}
    </StateShell>
  );
}

/**
 * A feature that is not available yet. States the reason honestly and, when
 * possible, points to something that does work. Never a dead button.
 */
export function UnavailableState({
  alternative,
  ...props
}: StateProps & { alternative?: { label: string; href: string } }) {
  return (
    <StateShell icon={<Clock aria-hidden />} {...props}>
      {alternative && (
        <Link href={alternative.href} className={buttonStyles({ variant: "secondary", size: "sm" })}>
          {alternative.label}
        </Link>
      )}
    </StateShell>
  );
}

export function LoadingState({ rows = 4, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" style={{ opacity: 1 - i * 0.18 }} />
      ))}
    </div>
  );
}

const NOTICE_TONES = {
  info: { icon: Info, className: "border-info/30 bg-info/5 [&>svg]:text-info" },
  warning: { icon: TriangleAlert, className: "border-warning/35 bg-warning/5 [&>svg]:text-warning" },
} as const;

/** Inline callout for disclosures, e.g. "illustrative data" or availability notes. */
export function Notice({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof NOTICE_TONES;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { icon: Icon, className: toneClass } = NOTICE_TONES[tone];
  return (
    <div className={cn("flex gap-3 rounded-md border px-4 py-3 text-sm leading-relaxed", toneClass, className)}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>
        {title && <p className="font-medium text-text">{title}</p>}
        <div className="text-text-muted">{children}</div>
      </div>
    </div>
  );
}
