import { ArrowRight, PenLine } from "lucide-react";
import Link from "next/link";
import { EvidenceBadge } from "@/components/evidence/evidence-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Blueprint, ExampleTask } from "@/content/home";

export function BlueprintCard({
  blueprint,
  example,
  linkToBuilder = true,
}: {
  blueprint: Blueprint;
  example: ExampleTask;
  linkToBuilder?: boolean;
}) {
  const href = `/builder?example=${encodeURIComponent(example.id)}&intent=${encodeURIComponent(example.intent)}`;
  return (
    <Card interactive={linkToBuilder} className="flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold tracking-tight">
          {linkToBuilder ? (
            <Link href={href} data-stretched className="outline-none after:absolute after:inset-0 after:content-['']">
              {example.label}
            </Link>
          ) : (
            example.label
          )}
        </h3>
        <EvidenceBadge level={blueprint.evidence} className="relative z-10 shrink-0" />
      </div>
      <p className="mt-2 text-sm leading-relaxed text-text-muted">{example.intent}</p>
      <dl className="mt-4 flex flex-col gap-3 text-sm">
        <div>
          <dt className="eyebrow text-text-subtle">Required</dt>
          <dd className="mt-1.5 flex flex-wrap gap-1.5">
            {blueprint.required.map((c) => (
              <Badge key={c} tone="accent">
                {c}
              </Badge>
            ))}
          </dd>
        </div>
        <div>
          <dt className="eyebrow text-text-subtle">Optional</dt>
          <dd className="mt-1.5 flex flex-wrap gap-1.5">
            {blueprint.optional.map((c) => (
              <Badge key={c}>{c}</Badge>
            ))}
          </dd>
        </div>
        {blueprint.writes && (
          <div>
            <dt className="eyebrow text-text-subtle">Writes (off by default)</dt>
            <dd className="mt-1.5 flex flex-wrap gap-1.5">
              {blueprint.writes.map((c) => (
                <Badge key={c} tone="warning">
                  <PenLine aria-hidden />
                  {c}
                </Badge>
              ))}
            </dd>
          </div>
        )}
        <div>
          <dt className="eyebrow text-text-subtle">Agent handles</dt>
          <dd className="mt-1 text-text-muted">{blueprint.agentHandles}</dd>
        </div>
      </dl>
      {linkToBuilder && (
        <p className="mt-auto flex items-center gap-1.5 pt-5 text-sm font-medium text-accent-text" aria-hidden>
          Start with this objective <ArrowRight className="size-4" />
        </p>
      )}
    </Card>
  );
}
