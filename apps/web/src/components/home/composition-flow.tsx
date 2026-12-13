import { Bot, Check, Plug } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Conceptual diagram (not data): tools from several providers are selected
 * individually, composed into one stack, and exposed through one endpoint.
 * Pure HTML/CSS; reflows vertically on small screens.
 */
const PROVIDERS = [
  {
    name: "Provider A",
    capability: "Web search",
    tools: [
      { name: "search", on: true },
      { name: "news", on: false },
    ],
  },
  {
    name: "Provider B",
    capability: "Content extraction",
    tools: [
      { name: "scrape", on: true },
      { name: "crawl", on: false },
      { name: "map", on: false },
    ],
  },
  {
    name: "Provider C",
    capability: "Storage",
    tools: [
      { name: "query", on: true },
      { name: "write", on: false },
    ],
  },
];

function Connector() {
  return (
    <div aria-hidden className="flex items-center justify-center py-1 md:px-1 md:py-0">
      <span className="si-flow h-8 w-px md:h-px md:w-10" />
    </div>
  );
}

export function CompositionFlow() {
  const selected = PROVIDERS.flatMap((p) =>
    p.tools.filter((t) => t.on).map((t) => `${p.name.at(-1)!.toLowerCase()}.${t.name}`),
  );
  return (
    <figure className="rounded-lg border border-border bg-canvas-2 p-4 md:p-6">
      <div className="grid items-center md:grid-cols-[minmax(0,1.3fr)_auto_minmax(0,1fr)_auto_minmax(0,0.9fr)]">
        <ul className="flex flex-col gap-2">
          {PROVIDERS.map((p) => (
            <li key={p.name} className="rounded-md border border-border bg-surface p-3">
              <p className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-text">{p.name}</span>
                <span className="text-xs text-text-subtle">{p.capability}</span>
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {p.tools.map((t) => (
                  <li
                    key={t.name}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-2xs",
                      t.on ? "border-accent-text/50 bg-accent-soft text-text" : "border-border text-text-subtle",
                    )}
                  >
                    {t.on && <Check aria-hidden className="size-3 text-accent-text" />}
                    {t.name}
                    <span className="sr-only">{t.on ? "(selected)" : "(not selected)"}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <Connector />
        <div className="rounded-md border border-accent-text/40 bg-surface p-4">
          <p className="eyebrow text-accent-text">Your stack</p>
          <ul className="mt-3 flex flex-col gap-1.5 font-mono text-xs">
            {selected.map((s) => (
              <li key={s} className="flex items-center gap-2 text-text">
                <span aria-hidden className="size-1.5 rounded-full bg-accent-text" />
                {s}
              </li>
            ))}
          </ul>
          <p className="mt-3 border-t border-border pt-3 font-mono text-2xs text-text-subtle">
            3 of 7 tools · 3/3 capabilities
          </p>
        </div>
        <Connector />
        <div className="flex flex-col gap-2">
          <div className="rounded-md border border-border bg-surface p-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Plug aria-hidden className="size-4 text-text-muted" /> One MCP endpoint
            </p>
            <p className="mt-1 truncate font-mono text-2xs text-text-subtle">/mcp/stk_…</p>
          </div>
          <div className="rounded-md border border-border bg-surface p-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Bot aria-hidden className="size-4 text-text-muted" /> Your agent
            </p>
            <p className="mt-1 text-2xs text-text-subtle">Your model, your framework</p>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-xs text-text-subtle">
        Conceptual diagram. Provider and tool names are placeholders, not recommendations.
      </figcaption>
    </figure>
  );
}
