import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ExternalLink, FlaskConical, KeyRound, Lock } from "lucide-react";
import type { DataClass } from "@stack-intel/contracts";
import { capabilityHref, exploreHref, parseExploreParams, toolHref } from "@/catalog/explore-params";
import { APPROVED_ENDPOINTS } from "@/catalog/discovery-policy";
import { REGISTRY_NAME_RE } from "@/catalog/registry";
import { getCapability } from "@/catalog/taxonomy";
import { CopyButton } from "@/components/code/copy-button";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import { CatalogError, CatalogNotConfigured } from "@/components/explore/catalog-states";
import { ProvenanceList, SidePanel } from "@/components/explore/provenance-list";
import { PublisherBadge, verificationExplainer } from "@/components/explore/publisher-badge";
import { ConnectionBadges, displayName } from "@/components/explore/server-row";
import { ToolRow } from "@/components/explore/tool-row";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { LoadingState, Notice } from "@/components/states/states";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { PILOT_STUDY } from "@/content/home";
import { TRACKED_SERVERS } from "@/content/registry-snapshot-schema";
import { formatDate } from "@/lib/format";
import { getServer } from "@/server/catalog/queries";
import type { ServerDetail } from "@/server/catalog/types";
import { isDatabaseConfigured } from "@/server/db/client";

function nameFrom(segments: string[]): string | null {
  const name = segments.map((s) => decodeURIComponent(s)).join("/");
  return REGISTRY_NAME_RE.test(name) ? name : null;
}

export async function generateMetadata({ params }: PageProps<"/explore/[...name]">): Promise<Metadata> {
  const name = nameFrom((await params).name);
  // Thin registry-only pages stay out of search indexes until we add observed evidence.
  return {
    title: name ? `${name} · Explore` : "Server not found",
    description: name
      ? `${name}: transport, authentication, tools and provenance for this MCP server, from the Official MCP Registry.`
      : undefined,
    robots: { index: false, follow: true },
  };
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-lg font-semibold text-text">
        {title}
      </h2>
      {children}
    </section>
  );
}

function ToolsSection({ server }: { server: ServerDetail }) {
  if (server.tools.length > 0) {
    return (
      <Section id="tools-heading" title={`Tools (${server.tools.length})`}>
        <p className="text-sm text-text-muted">
          Observed by calling <code className="font-mono text-xs">tools/list</code> on{" "}
          <span className="font-mono text-xs break-all">{server.toolsEndpoint}</span>
          {server.toolsDiscoveredAt && <> on {formatDate(server.toolsDiscoveredAt)}</>}
          {server.toolsProtocolVersion && <> (protocol {server.toolsProtocolVersion})</>}. Descriptions are written by
          the publisher.
        </p>
        <div className="rounded-lg border border-border bg-surface px-4">
          {server.tools.map((t) => (
            <ToolRow key={t.name} tool={t} />
          ))}
        </div>
      </Section>
    );
  }
  const approved = APPROVED_ENDPOINTS.some((e) => e.server === server.name);
  const reason = approved
    ? "Its endpoint is approved for discovery, but we haven't run tools/list against it yet."
    : !server.hasRemote
      ? "This server is distributed as a package that runs locally. We don't install or execute packages to list their tools."
      : server.credentialsDeclared
        ? "Its remote endpoint declares credentials. We only run discovery without credentials, so its tool list hasn't been observed."
        : "Its remote endpoint isn't on our approved discovery list yet. We add endpoints after review, one at a time.";
  return (
    <Section id="tools-heading" title="Tools">
      <Notice tone="info" title="No tools observed yet">
        {reason} The Official MCP Registry describes servers, not their tools, so we don&apos;t show tools we
        haven&apos;t observed.
      </Notice>
    </Section>
  );
}

function ConnectionSection({ server }: { server: ServerDetail }) {
  return (
    <Section id="connection-heading" title="Connection">
      {server.remotes.length > 0 && (
        <Table caption="Remote endpoints declared in the registry">
          <THead>
            <TR>
              <TH>Transport</TH>
              <TH>URL</TH>
              <TH>Declared headers</TH>
            </TR>
          </THead>
          <TBody>
            {server.remotes.map((r) => (
              <TR key={`${r.transport}-${r.url}`}>
                <TD>{r.transport === "streamable_http" ? "Streamable HTTP" : "SSE"}</TD>
                <TD className="font-mono text-xs break-all">{r.url}</TD>
                <TD>
                  {r.headers.length === 0 ? (
                    <span className="text-text-subtle">None</span>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {r.headers.map((h) => (
                        <li key={h.name} className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs">{h.name}</span>
                          {h.secret && (
                            <Badge tone="outline">
                              <Lock aria-hidden /> secret
                            </Badge>
                          )}
                          {h.required && <Badge tone="outline">required</Badge>}
                        </li>
                      ))}
                    </ul>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      {server.packages.length > 0 && (
        <Table caption="Packages declared in the registry">
          <THead>
            <TR>
              <TH>Registry</TH>
              <TH>Package</TH>
              <TH>Transport</TH>
              <TH>Environment variables</TH>
            </TR>
          </THead>
          <TBody>
            {server.packages.map((p) => (
              <TR key={`${p.registry}-${p.identifier}`}>
                <TD>{p.registry}</TD>
                <TD className="font-mono text-xs break-all">
                  {p.identifier}
                  {p.version && <span className="text-text-subtle">@{p.version}</span>}
                </TD>
                <TD>{p.transport ?? <span className="text-text-subtle">Not declared</span>}</TD>
                <TD>
                  {p.envVars.length === 0 ? (
                    <span className="text-text-subtle">None</span>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {p.envVars.map((v) => (
                        <li key={v.name} className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs">{v.name}</span>
                          {v.secret && (
                            <Badge tone="outline">
                              <KeyRound aria-hidden /> secret
                            </Badge>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      {server.remotes.length === 0 && server.packages.length === 0 && (
        <p className="text-sm text-text-muted">The registry entry declares no remote endpoint or package.</p>
      )}
      {(server.remotes.length > 0 || server.packages.length > 0) && (
        <p className="text-xs text-text-subtle">
          Header and variable names are shown; values never are. A remote endpoint can still require OAuth sign-in that
          the registry doesn&apos;t declare.
        </p>
      )}
    </Section>
  );
}

function CapabilitiesSection({ server }: { server: ServerDetail }) {
  return (
    <Section id="capabilities-heading" title="Capabilities">
      {server.capabilities.length === 0 ? (
        <p className="text-sm text-text-muted">No capability matched this server&apos;s registry description.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {server.capabilities.map((c) => (
            <li key={c.capability} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <Link
                href={capabilityHref(c.capability)}
                className="text-sm font-medium text-text hover:text-accent-text"
              >
                {getCapability(c.capability)?.name ?? c.capability}
              </Link>
              <span className="text-xs text-text-subtle">
                {c.method === "curated" ? (
                  "Reviewed by Stack Intelligence"
                ) : (
                  <>Keyword match: &ldquo;{c.evidence}&rdquo;</>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-text-subtle">
        Keyword matches come from publisher text and can be wrong. Sharing a capability doesn&apos;t make two servers
        interchangeable.
      </p>
    </Section>
  );
}

function EvidenceSection({ server }: { server: ServerDetail }) {
  const provider = TRACKED_SERVERS.find((t) => t.name === server.name)?.provider;
  const pilot = provider ? PILOT_STUDY.stacks.filter((s) => (s.providers as readonly string[]).includes(provider)) : [];
  return (
    <Section id="evidence-heading" title="Benchmark evidence">
      <div className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4">
        <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0 text-text-subtle" />
        <div className="text-sm text-text-muted">
          <p>No controlled experiments have measured this server yet.</p>
          {pilot.length > 0 && (
            <p className="mt-2">
              It is part of{" "}
              {pilot.map((s, i) => (
                <span key={s.id}>
                  {i > 0 && ", "}
                  <span className="font-medium text-text">
                    Stack {s.id} ({s.providers.join(" + ")})
                  </span>
                </span>
              ))}{" "}
              in our planned pilot study, which hasn&apos;t run.{" "}
              <Link href="/benchmarks" className="text-accent-text underline underline-offset-4 hover:decoration-2">
                See the study design
              </Link>
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}

async function ServerContent({ params }: { params: PageProps<"/explore/[...name]">["params"] }) {
  await connection();
  const name = nameFrom((await params).name);
  if (!name) notFound();
  if (!isDatabaseConfigured()) return <CatalogNotConfigured />;
  let server: ServerDetail | null;
  try {
    server = await getServer(name);
  } catch (err) {
    console.error("explore: server query failed", err);
    return <CatalogError />;
  }
  if (!server) notFound();
  const [namespace, tail] = server.name.split("/");

  return (
    <>
      <div className="border-b border-border">
        <div className="container-page py-10 md:py-12">
          <Breadcrumbs
            items={[
              { label: "Explore", href: "/explore" },
              { label: namespace, href: exploreHref(parseExploreParams({}), { ns: namespace }) },
              { label: tail },
            ]}
          />
          <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0 max-w-3xl">
              <h1 className="display-2 text-4xl break-words md:text-5xl">{displayName(server)}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="font-mono text-sm break-all text-text-muted">{server.name}</span>
                <CopyButton value={server.name} label="Copy registry name" />
                <PublisherBadge publisher={server.publisher} />
              </div>
              {server.description && (
                <p className="mt-4 text-base leading-relaxed text-text-muted md:text-lg">{server.description}</p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <DataClassBadge dataClass={server.dataClass as DataClass} />
                <Badge tone="outline">v{server.version}</Badge>
                <ConnectionBadges {...server} />
                {server.status === "deprecated" && <Badge tone="warning">Deprecated in the registry</Badge>}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {server.websiteUrl && (
                <a
                  href={server.websiteUrl}
                  rel="nofollow noopener noreferrer"
                  target="_blank"
                  className={buttonStyles({ variant: "secondary", size: "sm" })}
                >
                  Website <ExternalLink aria-hidden />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
              {server.repositoryUrl && (
                <a
                  href={server.repositoryUrl}
                  rel="nofollow noopener noreferrer"
                  target="_blank"
                  className={buttonStyles({ variant: "secondary", size: "sm" })}
                >
                  Repository <ExternalLink aria-hidden />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="container-page grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-10">
          <ToolsSection server={server} />
          <ConnectionSection server={server} />
          <CapabilitiesSection server={server} />
          <EvidenceSection server={server} />
        </div>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
          <SidePanel title="Provenance">
            <ProvenanceList
              items={[
                {
                  label: "Source",
                  value: (
                    <a
                      href={server.sourceUrl}
                      rel="nofollow noopener noreferrer"
                      className="text-accent-text underline-offset-4 hover:underline"
                    >
                      {server.sourceId === "test_fixture" ? "Test fixture" : "Official MCP Registry"}
                    </a>
                  ),
                },
                ...(server.publishedAt ? [{ label: "Published", value: formatDate(server.publishedAt) }] : []),
                ...(server.registryUpdatedAt
                  ? [{ label: "Updated", value: formatDate(server.registryUpdatedAt) }]
                  : []),
                { label: "First seen", value: formatDate(server.firstObservedAt) },
                { label: "Last seen", value: formatDate(server.lastObservedAt) },
                {
                  label: "Hash",
                  value: (
                    <span className="font-mono text-2xs break-all text-text-muted" title={server.contentHash}>
                      {server.contentHash.slice(0, 19)}…
                    </span>
                  ),
                },
              ]}
            />
          </SidePanel>
          <SidePanel title="Publisher">
            <p className="font-mono text-sm break-all text-text">{server.publisher.namespace}</p>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              {verificationExplainer(server.publisher.verification)}
            </p>
            <Link
              href={exploreHref(parseExploreParams({}), { ns: server.publisher.namespace })}
              className="mt-3 inline-block text-sm text-accent-text underline-offset-4 hover:underline"
            >
              All servers in this namespace
            </Link>
            <Link
              href={`/publishers/${encodeURIComponent(server.publisher.namespace)}`}
              className="mt-1 block text-sm text-accent-text underline-offset-4 hover:underline"
            >
              Publisher profile
            </Link>
          </SidePanel>
          {server.tools.length > 0 && (
            <SidePanel title="Use a tool">
              <p className="text-sm text-text-muted">
                Open a tool to see its full input schema or start a stack with it.
              </p>
              <Link
                href={toolHref(server.name, server.tools[0].name)}
                className="mt-3 inline-block text-sm text-accent-text underline-offset-4 hover:underline"
              >
                Start with {server.tools[0].name}
              </Link>
            </SidePanel>
          )}
        </aside>
      </div>
    </>
  );
}

export default function ServerPage({ params }: PageProps<"/explore/[...name]">) {
  return (
    <Suspense
      fallback={
        <div className="container-page py-12">
          <LoadingState rows={5} label="Loading server" />
        </div>
      }
    >
      <ServerContent params={params} />
    </Suspense>
  );
}
