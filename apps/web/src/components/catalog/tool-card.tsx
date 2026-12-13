import type { EvidenceLevel } from "@stack-intel/contracts";
import { Eye } from "lucide-react";
import Link from "next/link";
import { EvidenceBadge } from "@/components/evidence/evidence-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProviderIdentity } from "./provider-identity";

export type ToolCardProps = {
  /** Exact MCP tool name, e.g. `web_search`. */
  name: string;
  description: string;
  server: { title: string; publisherName: string; namespace?: string };
  capabilities: string[];
  /** Publisher-declared MCP annotation. A hint, not a verified property. */
  readOnlyHint?: boolean;
  evidence: EvidenceLevel;
  href?: string;
};

export function ToolCard({ name, description, server, capabilities, readOnlyHint, evidence, href }: ToolCardProps) {
  return (
    <Card interactive={Boolean(href)} className="flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 font-mono text-sm font-medium text-text">
          {href ? (
            <Link
              href={href}
              data-stretched
              className="break-all outline-none after:absolute after:inset-0 after:content-['']"
            >
              {name}
            </Link>
          ) : (
            <span className="break-all">{name}</span>
          )}
        </h3>
        <EvidenceBadge level={evidence} className="relative z-10 shrink-0" />
      </div>
      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-text-muted">{description}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {capabilities.map((c) => (
          <Badge key={c}>{c}</Badge>
        ))}
        {readOnlyHint && (
          <Badge tone="outline" title="Declared by the publisher via MCP annotations; not independently verified">
            <Eye aria-hidden />
            Declares read-only
          </Badge>
        )}
      </div>
      <div className="mt-auto pt-5">
        <ProviderIdentity name={server.publisherName} namespace={server.namespace ?? server.title} size="sm" />
      </div>
    </Card>
  );
}
