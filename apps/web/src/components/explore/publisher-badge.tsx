import { BadgeCheck, UserRound } from "lucide-react";
import type { PublisherSummary } from "@/server/catalog/types";
import { cn } from "@/lib/cn";

/**
 * How the registry authenticated the publisher: a verified domain
 * (reverse-DNS namespace) or a GitHub account (io.github.*). Stated factually;
 * neither implies the server is official, safe or endorsed.
 */
export function PublisherBadge({ publisher, className }: { publisher: PublisherSummary; className?: string }) {
  const domain = publisher.verification === "domain";
  const Icon = domain ? BadgeCheck : UserRound;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-xs text-text-muted", className)}>
      <Icon aria-hidden className={cn("size-3.5 shrink-0", domain ? "text-accent-text" : "text-text-subtle")} />
      <span className="truncate">{publisher.displayName}</span>
      <span className="sr-only">{domain ? "(domain-verified namespace)" : "(GitHub account namespace)"}</span>
    </span>
  );
}

export function verificationExplainer(verification: PublisherSummary["verification"]): string {
  return verification === "domain"
    ? "The registry verified control of this domain (DNS or HTTP challenge) before allowing publication in this namespace."
    : "The registry verified this GitHub account before allowing publication in this namespace. Anyone can create a GitHub account, so a familiar name is not proof of official provenance.";
}
