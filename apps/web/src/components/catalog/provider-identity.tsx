import { cn } from "@/lib/cn";

function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s.-]/gu, "")
    .split(/[\s.-]+/)
    .filter(Boolean);
  const letters = words.length >= 2 ? `${words[0]![0]}${words[1]![0]}` : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

const SIZES = {
  sm: { box: "size-6 text-[0.6rem]", name: "text-sm", ns: "text-2xs" },
  md: { box: "size-8 text-2xs", name: "text-sm", ns: "text-xs" },
  lg: { box: "size-12 text-sm", name: "text-lg font-semibold", ns: "text-xs" },
} as const;

type ProviderIdentityProps = {
  name: string;
  /** Registry namespace, e.g. `io.github.example`. Shown verbatim. */
  namespace?: string;
  size?: keyof typeof SIZES;
  className?: string;
};

/**
 * Publisher/provider identity. Uses a neutral monogram rather than fetched
 * logos: we never display third-party marks we haven't verified or licensed.
 */
export function ProviderIdentity({ name, namespace, size = "md", className }: ProviderIdentityProps) {
  const s = SIZES[size];
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center rounded-md border border-border bg-surface-2 font-mono font-medium text-text-muted",
          s.box,
        )}
      >
        {initials(name)}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={cn("truncate leading-tight text-text", s.name)}>{name}</span>
        {namespace && (
          <span className={cn("truncate font-mono leading-tight text-text-subtle", s.ns)}>{namespace}</span>
        )}
      </span>
    </span>
  );
}
