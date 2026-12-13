import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { CopyButton } from "./copy-button";

type CodeBlockProps = {
  code: string;
  /** Shown in the header, e.g. a filename or "json". */
  title?: ReactNode;
  language?: string;
  copy?: boolean;
  className?: string;
};

/** Server-rendered code block. Only the copy button ships JavaScript. */
export function CodeBlock({ code, title, language, copy = true, className }: CodeBlockProps) {
  return (
    <figure className={cn("overflow-hidden rounded-lg border border-border bg-canvas-2", className)}>
      {(title || language || copy) && (
        <figcaption className="flex items-center justify-between gap-3 border-b border-border px-3 py-1.5">
          <span className="truncate font-mono text-2xs text-text-subtle">{title ?? language}</span>
          {copy && <CopyButton value={code} />}
        </figcaption>
      )}
      <pre className="overflow-x-auto p-4 text-[0.8125rem] leading-relaxed" tabIndex={0}>
        <code className={language ? `language-${language}` : undefined}>{code}</code>
      </pre>
    </figure>
  );
}

/** A single shell command with a prompt marker and copy action. */
export function CommandLine({ command, className }: { command: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-md border border-border bg-canvas-2 py-1.5 pl-3 pr-1.5 font-mono text-[0.8125rem]",
        className,
      )}
    >
      <span aria-hidden className="select-none text-text-subtle">
        $
      </span>
      {/* Focusable so keyboard users can scroll long commands. */}
      <code
        tabIndex={0}
        aria-label={`Command: ${command}`}
        className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-sm py-1 [scrollbar-width:thin]"
      >
        {command}
      </code>
      <CopyButton value={command} />
    </div>
  );
}
