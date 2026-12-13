import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type SearchInputProps = Omit<ComponentProps<"input">, "type"> & {
  /** Accessible name. Required because the visual label is the placeholder/icon. */
  label: string;
  shortcut?: string;
};

/** Native search field: works inside a plain GET <form> with no client JavaScript. */
export function SearchInput({ label, shortcut, className, ...props }: SearchInputProps) {
  return (
    <div className={cn("relative flex items-center", className)}>
      <Search aria-hidden className="pointer-events-none absolute left-3 size-4 text-text-subtle" />
      <input
        type="search"
        aria-label={label}
        className={cn(
          "h-10 w-full rounded-md border border-border-strong bg-surface pl-9 text-sm text-text placeholder:text-text-subtle",
          "transition-colors hover:border-text-subtle focus-visible:border-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/40",
          "[&::-webkit-search-cancel-button]:hidden",
          shortcut ? "pr-12" : "pr-3",
        )}
        {...props}
      />
      {shortcut && (
        <kbd className="pointer-events-none absolute right-2.5 rounded-sm border border-border bg-surface-2 px-1.5 font-mono text-2xs text-text-subtle">
          {shortcut}
        </kbd>
      )}
    </div>
  );
}
