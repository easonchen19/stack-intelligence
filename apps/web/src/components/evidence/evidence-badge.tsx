import type { EvidenceLevel } from "@stack-intel/contracts";
import { EVIDENCE_LEVEL_RANK } from "@stack-intel/contracts";
import { CircleDashed, FlaskConical, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { site } from "@/lib/site";

export const EVIDENCE_META: Record<EvidenceLevel, { label: string; icon: LucideIcon; description: string }> = {
  candidate: {
    label: "Candidate",
    icon: CircleDashed,
    description: "Composed from capability data only. Not yet observed in use or tested by us.",
  },
  community_observed: {
    label: "Community-observed",
    icon: Users,
    description: "Seen in public configurations. Indicates real-world use, not measured performance.",
  },
  benchmark_tested: {
    label: "Benchmark-tested",
    icon: FlaskConical,
    description: `Supported by ${site.name} Lab controlled experiments on relevant tasks.`,
  },
  production_validated: {
    label: "Production-validated",
    icon: ShieldCheck,
    description: "Supported by qualified external production workloads, aggregated and anonymized.",
  },
};

function Pips({ level }: { level: EvidenceLevel }) {
  const filled = EVIDENCE_LEVEL_RANK[level] + 1;
  return (
    <span aria-hidden className="flex gap-0.5">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={cn("h-2.5 w-1 rounded-[1px]", i <= filled ? "bg-accent-text" : "bg-border")} />
      ))}
    </span>
  );
}

/**
 * Evidence level as icon + label + 4-step meter. Never color alone; the
 * tooltip adds the definition, which is also shown by <EvidenceLegend />.
 */
export function EvidenceBadge({ level, className }: { level: EvidenceLevel; className?: string }) {
  const meta = EVIDENCE_META[level];
  const Icon = meta.icon;
  return (
    <Tooltip content={meta.description}>
      <span
        tabIndex={0}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-2xs font-medium leading-4 text-text-muted",
          className,
        )}
      >
        <Icon aria-hidden className="size-3" />
        <span>
          <span className="sr-only">Evidence: </span>
          {meta.label}
        </span>
        <Pips level={level} />
      </span>
    </Tooltip>
  );
}

export function EvidenceLegend({ className }: { className?: string }) {
  return (
    <dl className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {(Object.keys(EVIDENCE_META) as EvidenceLevel[]).map((level) => {
        const meta = EVIDENCE_META[level];
        const Icon = meta.icon;
        return (
          <div key={level} className="rounded-md border border-border bg-surface p-4">
            <dt className="flex items-center justify-between gap-2 text-sm font-medium">
              <span className="flex items-center gap-2">
                <Icon aria-hidden className="size-4 text-text-muted" />
                {meta.label}
              </span>
              <Pips level={level} />
            </dt>
            <dd className="mt-2 text-sm leading-relaxed text-text-muted">{meta.description}</dd>
          </div>
        );
      })}
    </dl>
  );
}
