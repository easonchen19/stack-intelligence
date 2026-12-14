import { cn } from "@/lib/cn";
import { site } from "@/lib/site";

/** Three stacked bars of decreasing length: tools composing into one stack. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={cn("size-5 text-accent-text", className)} fill="currentColor">
      <rect x="2" y="3" width="16" height="3.5" rx="1.25" />
      <rect x="2" y="8.25" width="11.5" height="3.5" rx="1.25" opacity=".72" />
      <rect x="2" y="13.5" width="7" height="3.5" rx="1.25" opacity=".46" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="whitespace-nowrap text-[0.95rem] font-semibold lowercase tracking-tight text-text">
        {site.name.toLowerCase()}
      </span>
    </span>
  );
}
