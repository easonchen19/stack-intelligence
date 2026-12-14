import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { FlaskConical, Plus } from "lucide-react";
import type { DataClass } from "@stack-intel/contracts";
import { capabilityHref, serverHref } from "@/catalog/explore-params";
import { REGISTRY_NAME_RE } from "@/catalog/registry";
import { getCapability } from "@/catalog/taxonomy";
import { CodeBlock } from "@/components/code/code-block";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import { CatalogError, CatalogNotConfigured } from "@/components/explore/catalog-states";
import { ProvenanceList, SidePanel } from "@/components/explore/provenance-list";
import { PublisherBadge } from "@/components/explore/publisher-badge";
import { ToolRow } from "@/components/explore/tool-row";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { LoadingState, Notice } from "@/components/states/states";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { getTool } from "@/server/catalog/queries";
import type { ToolDetail } from "@/server/catalog/types";
import { isDatabaseConfigured } from "@/server/db/client";

function parsePath(segments: string[]): { server: string; tool: string } | null {
  const parts = segments.map((s) => decodeURIComponent(s));
  if (parts.length < 3) return null;
  const server = `${parts[0]}/${parts[1]}`;
  const tool = parts.slice(2).join("/");
  return REGISTRY_NAME_RE.test(server) && tool.length > 0 && tool.length <= 128 ? { server, tool } : null;
}

export async function generateMetadata({ params }: PageProps<"/tools/[...path]">): Promise<Metadata> {
  const parsed = parsePath((await params).path);
  return {
    title: parsed ? `${parsed.tool} · ${parsed.server}` : "Tool not found",
    description: parsed ? `Input schema, capabilities and provenance for the ${parsed.tool} MCP tool.` : undefined,
    // Registry records we add little to yet: kept out of search, like server pages.
    robots: { index: false, follow: true },
  };
}

type SchemaProperty = { type?: unknown; description?: unknown; enum?: unknown; default?: unknown };

function typeLabel(prop: SchemaProperty): string {
  if (Array.isArray(prop.enum)) return `enum (${prop.enum.length})`;
  if (Array.isArray(prop.type)) return prop.type.join(" | ");
  return typeof prop.type === "string" ? prop.type : "any";
}

function ParameterTable({ schema }: { schema: Record<string, unknown> }) {
  const props = (schema.properties && typeof schema.properties === "object" ? schema.properties : {}) as Record<
    string,
    SchemaProperty
  >;
  const required = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);
  const entries = Object.entries(props);
  if (entries.length === 0) return <p className="text-sm text-text-muted">This tool takes no parameters.</p>;
  return (
    <Table caption="Top-level input parameters">
      <THead>
        <TR>
          <TH>Parameter</TH>
          <TH>Type</TH>
          <TH>Required</TH>
          <TH>Description</TH>
        </TR>
      </THead>
      <TBody>
        {entries.map(([name, prop]) => (
          <TR key={name}>
            <TD className="font-mono text-xs">{name}</TD>
            <TD className="font-mono text-xs text-text-muted">{typeLabel(prop)}</TD>
            <TD>{required.has(name) ? "Yes" : <span className="text-text-subtle">No</span>}</TD>
            <TD className="text-sm text-text-muted">
              {typeof prop.description === "string" ? prop.description.slice(0, 400) : ""}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

const HINTS: { key: string; label: string }[] = [
  { key: "readOnlyHint", label: "Read-only" },
  { key: "destructiveHint", label: "Destructive" },
  { key: "idempotentHint", label: "Idempotent" },
  { key: "openWorldHint", label: "Open world" },
];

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

async function ToolContent({ params }: { params: PageProps<"/tools/[...path]">["params"] }) {
  await connection();
  const parsed = parsePath((await params).path);
  if (!parsed) notFound();
  if (!isDatabaseConfigured()) return <CatalogNotConfigured />;
  let tool: ToolDetail | null;
  try {
    tool = await getTool(parsed.server, parsed.tool);
  } catch (err) {
    console.error("explore: tool query failed", err);
    return <CatalogError />;
  }
  if (!tool) notFound();
  const hints = HINTS.filter((h) => typeof tool.annotations?.[h.key] === "boolean");
  const addHref = `/builder?add=${encodeURIComponent(`${tool.serverName}/${tool.name}`)}`;

  return (
    <>
      <div className="border-b border-border">
        <div className="container-page py-10 md:py-12">
          <Breadcrumbs
            items={[
              { label: "Explore", href: "/explore" },
              { label: tool.server.title || tool.serverName, href: serverHref(tool.serverName) },
              { label: tool.name },
            ]}
          />
          <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0 max-w-3xl">
              <p className="eyebrow mb-3 text-accent-text">MCP tool</p>
              <h1 className="font-mono text-3xl font-semibold tracking-tight break-all text-text md:text-4xl">
                {tool.name}
              </h1>
              {tool.title && <p className="mt-2 text-lg text-text">{tool.title}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Link href={serverHref(tool.serverName)} className="font-mono text-sm text-text-muted hover:text-text">
                  {tool.serverName}
                </Link>
                <PublisherBadge publisher={tool.server.publisher} />
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <DataClassBadge dataClass={tool.dataClass as DataClass} />
                {tool.annotations?.readOnlyHint === true && <Badge tone="outline">Read-only hint</Badge>}
              </div>
            </div>
            <Link href={addHref} className={buttonStyles({ variant: "primary" })}>
              <Plus aria-hidden /> Start a stack with this tool
            </Link>
          </div>
        </div>
      </div>
      <div className="container-page grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-10">
          <Section id="description-heading" title="Description">
            {tool.description ? (
              <p className="text-sm leading-relaxed whitespace-pre-line text-text-muted" data-testid="tool-description">
                {tool.description}
              </p>
            ) : (
              <p className="text-sm text-text-subtle">The publisher provides no description.</p>
            )}
            <p className="text-xs text-text-subtle">Written by the publisher and shown as plain text. Not verified.</p>
          </Section>

          <Section id="input-heading" title="Input">
            <ParameterTable schema={tool.inputSchema} />
            <CodeBlock title="inputSchema" language="json" code={JSON.stringify(tool.inputSchema, null, 2)} />
          </Section>

          {tool.outputSchema && (
            <Section id="output-heading" title="Output">
              <CodeBlock title="outputSchema" language="json" code={JSON.stringify(tool.outputSchema, null, 2)} />
            </Section>
          )}

          <Section id="hints-heading" title="Behaviour hints">
            {hints.length === 0 ? (
              <p className="text-sm text-text-muted">The publisher declares no behaviour annotations for this tool.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {hints.map((h) => (
                  <li key={h.key}>
                    <Badge tone="outline">
                      {h.label}: {tool.annotations?.[h.key] ? "yes" : "no"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-text-subtle">
              MCP annotations are self-reported hints. We display them but never rely on them for security decisions.
            </p>
          </Section>

          <Section id="caps-heading" title="Capabilities">
            {tool.capabilities.length === 0 ? (
              <p className="text-sm text-text-muted">Not mapped to a capability yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
                {tool.capabilities.map((c) => (
                  <li key={c.capability} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <Link
                      href={capabilityHref(c.capability)}
                      className="text-sm font-medium text-text hover:text-accent-text"
                    >
                      {getCapability(c.capability)?.name ?? c.capability}
                    </Link>
                    <span className="text-xs text-text-subtle">
                      {c.method === "curated" ? (
                        <>Reviewed: {c.evidence}</>
                      ) : (
                        <>Keyword match: &ldquo;{c.evidence}&rdquo;</>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section id="alternatives-heading" title="Alternatives">
            <Notice tone="info">
              Tools listed here share a capability with this one. Functional similarity does not mean they are
              interchangeable: schemas, coverage, quality and cost can differ, and none of this has been benchmarked
              yet.
            </Notice>
            {tool.alternatives.length === 0 ? (
              <p className="text-sm text-text-muted">
                No observed tools on other servers share a capability with this one yet.
              </p>
            ) : (
              <div className="rounded-lg border border-border bg-surface px-4">
                {tool.alternatives.map((t) => (
                  <ToolRow
                    key={`${t.serverName}/${t.name}`}
                    tool={t}
                    note={`Shares ${getCapability(t.sharedCapability)?.name}`}
                  />
                ))}
              </div>
            )}
          </Section>

          <Section id="complements-heading" title="Often composed with">
            <p className="text-sm text-text-muted">
              Tools in roles that commonly sit next to this one in a stack. This is an editorial composition rule, not
              measured co-usage.
            </p>
            {tool.complements.length === 0 ? (
              <p className="text-sm text-text-subtle">No observed tools fill a complementary role yet.</p>
            ) : (
              <div className="rounded-lg border border-border bg-surface px-4">
                {tool.complements.map((t) => (
                  <ToolRow key={`${t.serverName}/${t.name}`} tool={t} note={getCapability(t.viaCapability)?.name} />
                ))}
              </div>
            )}
          </Section>

          <Section id="experiments-heading" title="Experiment results">
            <div className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4 text-sm text-text-muted">
              <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0 text-text-subtle" />
              No controlled experiments have measured this tool yet.
            </div>
          </Section>
        </div>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
          <SidePanel title="Provenance">
            <ProvenanceList
              items={[
                {
                  label: "Method",
                  value: tool.sourceId === "test_fixture" ? "Test fixture" : "tools/list, no credentials",
                },
                { label: "Endpoint", value: <span className="font-mono text-xs break-all">{tool.endpointUrl}</span> },
                { label: "Observed", value: formatDate(tool.discoveredAt) },
                ...(tool.protocolVersion
                  ? [{ label: "Protocol", value: <span className="font-mono text-xs">{tool.protocolVersion}</span> }]
                  : []),
                { label: "Registry version", value: <span className="font-mono text-xs">{tool.serverVersion}</span> },
                ...(tool.serverReportedVersion
                  ? [
                      {
                        label: "Server reports",
                        value: <span className="font-mono text-xs">{tool.serverReportedVersion}</span>,
                      },
                    ]
                  : []),
                {
                  label: "Hash",
                  value: (
                    <span className="font-mono text-2xs text-text-muted" title={tool.contentHash}>
                      {tool.contentHash.slice(0, 19)}…
                    </span>
                  ),
                },
              ]}
            />
          </SidePanel>
        </aside>
      </div>
    </>
  );
}

export default function ToolPage({ params }: PageProps<"/tools/[...path]">) {
  return (
    <Suspense
      fallback={
        <div className="container-page py-12">
          <LoadingState rows={5} label="Loading tool" />
        </div>
      }
    >
      <ToolContent params={params} />
    </Suspense>
  );
}
