import type { EvidenceLevel } from "@stack-intel/contracts";
import Link from "next/link";
import { EvidenceBadge } from "@/components/evidence/evidence-badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

export type StackCardProps = {
  name: string;
  objective: string;
  tools: { name: string; provider: string; role: string }[];
  coverage: { covered: number; required: number };
  evidence: EvidenceLevel;
  href?: string;
};

export function StackCard({ name, objective, tools, coverage, evidence, href }: StackCardProps) {
  const providers = new Set(tools.map((t) => t.provider)).size;
  const complete = coverage.covered >= coverage.required;
  return (
    <Card interactive={Boolean(href)} className="flex h-full flex-col">
      <div className="flex flex-col gap-2 p-5 pb-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold tracking-tight">
            {href ? (
              <Link href={href} data-stretched className="outline-none after:absolute after:inset-0 after:content-['']">
                {name}
              </Link>
            ) : (
              name
            )}
          </h3>
          <EvidenceBadge level={evidence} className="relative z-10 shrink-0" />
        </div>
        <p className="text-sm leading-relaxed text-text-muted">{objective}</p>
      </div>
      <ol className="mx-5 flex flex-col overflow-hidden rounded-md border border-border">
        {tools.map((tool, i) => (
          <li
            key={`${tool.provider}-${tool.name}`}
            className={cn("flex items-center gap-3 bg-canvas-2 px-3 py-2", i > 0 && "border-t border-border")}
          >
            <span className="font-mono text-2xs text-text-subtle tabular">{String(i + 1).padStart(2, "0")}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-text">{tool.provider}</span>
              <span className="block truncate font-mono text-2xs text-text-subtle">{tool.name}</span>
            </span>
            <span className="shrink-0 text-xs text-text-muted">{tool.role}</span>
          </li>
        ))}
      </ol>
      <dl className="mt-auto grid grid-cols-2 gap-4 p-5 pt-4">
        <div>
          <dt className="text-xs text-text-subtle">Capability coverage</dt>
          <dd className={cn("font-mono text-sm tabular", complete ? "text-text" : "text-warning")}>
            {coverage.covered}/{coverage.required}
            {!complete && <span className="sr-only"> (incomplete)</span>}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-text-subtle">Providers</dt>
          <dd className="font-mono text-sm tabular">{providers}</dd>
        </div>
      </dl>
    </Card>
  );
}
