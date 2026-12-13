import Link from "next/link";
import { Globe, HardDrive, KeyRound, Wrench } from "lucide-react";
import { capabilityHref, serverHref } from "@/catalog/explore-params";
import { getCapability } from "@/catalog/taxonomy";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import type { ServerListItem } from "@/server/catalog/types";
import { PublisherBadge } from "./publisher-badge";

export function displayName(server: { name: string; title: string | null }): string {
  return server.title || server.name.split("/")[1] || server.name;
}

const TRANSPORT_LABEL: Record<string, string> = { streamable_http: "Streamable HTTP", sse: "SSE" };

export function ConnectionBadges({
  hasRemote,
  remoteTransports,
  packageRegistries,
  credentialsDeclared,
}: Pick<ServerListItem, "hasRemote" | "remoteTransports" | "packageRegistries" | "credentialsDeclared">) {
  return (
    <>
      {hasRemote ? (
        <Badge tone="outline">
          <Globe aria-hidden />
          Remote · {remoteTransports.map((t) => TRANSPORT_LABEL[t] ?? t).join(", ")}
        </Badge>
      ) : packageRegistries.length > 0 ? (
        <Badge tone="outline">
          <HardDrive aria-hidden />
          Local · {packageRegistries.join(", ")}
        </Badge>
      ) : (
        <Badge tone="outline">No connection details</Badge>
      )}
      {credentialsDeclared && (
        <Badge tone="outline">
          <KeyRound aria-hidden />
          Credentials declared
        </Badge>
      )}
    </>
  );
}

export function ServerRow({ server }: { server: ServerListItem }) {
  const name = displayName(server);
  return (
    <article
      className="group relative flex flex-col gap-2.5 border-b border-border px-1 py-5 first:pt-1 last:border-b-0"
      data-testid="server-row"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 text-base font-semibold text-text">
          <Link href={serverHref(server.name)} className="after:absolute after:inset-0 hover:text-accent-text">
            {name}
          </Link>
        </h3>
        {server.registryUpdatedAt && (
          <span className="font-mono text-2xs text-text-subtle tabular">
            Updated {formatDate(server.registryUpdatedAt)}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="truncate font-mono text-xs text-text-subtle">{server.name}</span>
        <PublisherBadge publisher={server.publisher} />
      </div>
      {server.description && (
        <p className="line-clamp-2 text-sm leading-relaxed text-text-muted">{server.description}</p>
      )}
      <div className="relative z-10 flex flex-wrap items-center gap-1.5">
        {server.toolCount > 0 && (
          <Badge tone="accent">
            <Wrench aria-hidden />
            {server.toolCount} tools observed
          </Badge>
        )}
        <ConnectionBadges {...server} />
        {server.status === "deprecated" && <Badge tone="warning">Deprecated</Badge>}
        {server.capabilities.slice(0, 3).map((slug) => (
          <Link
            key={slug}
            href={capabilityHref(slug)}
            className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-2xs text-text-muted hover:border-border-strong hover:text-text"
          >
            {getCapability(slug)?.name ?? slug}
          </Link>
        ))}
      </div>
    </article>
  );
}
