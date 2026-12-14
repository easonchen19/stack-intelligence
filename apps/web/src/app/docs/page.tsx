import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CodeBlock } from "@/components/code/code-block";
import { StatusTag } from "@/components/home/status-tag";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Developer documentation for the Stack Intelligence public API (beta): recommendations, capabilities, saved stacks and the stack manifest format.",
  alternates: { canonical: "/docs" },
};

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "recommendations", label: "Recommendations" },
  { id: "capabilities", label: "Capabilities" },
  { id: "stacks", label: "Saved stacks" },
  { id: "manifest", label: "Manifest format" },
  { id: "errors", label: "Errors and limits" },
  { id: "data", label: "Research data" },
  { id: "gateway", label: "Gateway" },
] as const;

function Endpoint({ method, path }: { method: string; path: string }) {
  return (
    <p className="flex flex-wrap items-center gap-2 font-mono text-sm">
      <span className="rounded-sm bg-accent-soft px-1.5 py-0.5 text-xs font-semibold text-accent-text">{method}</span>
      <span className="break-all text-text">{path}</span>
    </p>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 border-t border-border pt-10 first:border-t-0 first:pt-0"
    >
      <h2 id={id} className="display-2 scroll-mt-24 text-2xl md:text-3xl">
        {title}
      </h2>
      <div className="flex min-w-0 flex-col gap-4 leading-relaxed text-text-muted">{children}</div>
    </section>
  );
}

const FIELDS: [string, string, string][] = [
  ["objective", "string, ≤ 500 chars", "What the agent must do, in plain language."],
  [
    "priority",
    "quality | simplicity | cost | speed",
    "Ordering preference. Cost and speed are not measured yet, so they don't change the order.",
  ],
  ["need", "string[] ≤ 12", "Capability slugs to require, in addition to those read from the objective."],
  ["drop", "string[] ≤ 12", "Capability slugs to leave out."],
  ["use", "string[] ≤ 20", "Registry server names to include (pinned)."],
  ["skip", "string[] ≤ 20", "Registry server names to exclude."],
  ["tools", "{ [server]: string[] }", "Tools to select on servers with observed tools."],
  ["local", "boolean", "Allow servers without a hosted endpoint. Default false."],
  ["name", "string, ≤ 120 chars", "Stack name (saving only)."],
];

const a = "font-medium text-accent-text underline underline-offset-2 hover:text-text";

export default function DocsPage() {
  const base = siteUrl().origin;
  return (
    <>
      <PageHeader
        eyebrow="Documentation"
        title="Public API (beta)"
        description="The same engine behind the Stack Builder, as JSON. Use it to get candidate stacks from your own tools and scripts. Endpoints may change while in beta; breaking changes will be announced here."
        meta={<StatusTag status="live" />}
      />
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-24 flex flex-col gap-1 text-sm">
            <p className="eyebrow mb-2 text-text-subtle">On this page</p>
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="py-1 text-text-muted hover:text-text">
                {s.label}
              </a>
            ))}
          </nav>
        </aside>
        <div className="flex min-w-0 flex-col gap-10">
          <Section id="overview" title="Overview">
            <p>
              Base URL <code className="font-mono text-sm text-text">{base}</code>. Requests and responses are JSON. No
              API key is needed. Every response that contains catalog data says which data class it comes from, and
              recommendations carry the evidence behind each pick. Today every recommendation is a <em>candidate</em>:
              composed from registry metadata and reviewed mappings, not yet benchmark-tested (see the{" "}
              <Link href="/methodology#evidence" className={a}>
                evidence levels
              </Link>
              ).
            </p>
          </Section>

          <Section id="recommendations" title="Recommendations">
            <Endpoint method="POST" path="/api/recommendations" />
            <p>Turns an objective into a candidate stack, with coverage, alternatives and exclusions.</p>
            <Table caption="Request body (all fields optional)">
              <THead>
                <TR>
                  <TH scope="col">Field</TH>
                  <TH scope="col">Type</TH>
                  <TH scope="col">Meaning</TH>
                </TR>
              </THead>
              <TBody>
                {FIELDS.map(([f, t, m]) => (
                  <TR key={f}>
                    <TH scope="row" className="font-mono text-xs">
                      {f}
                    </TH>
                    <TD className="font-mono text-xs">{t}</TD>
                    <TD>{m}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <CodeBlock
              language="bash"
              code={`curl -s ${base}/api/recommendations \\
  -H 'content-type: application/json' \\
  -d '{"objective": "Research companies and extract product pricing from their websites"}'`}
            />
            <p>
              The response includes <code className="font-mono text-sm">requirements</code> (capabilities read from the
              objective, each with the words that triggered it), <code className="font-mono text-sm">stack</code> (each
              server with its role, covered capabilities, selected tools and evidence),{" "}
              <code className="font-mono text-sm">coverage</code>,{" "}
              <code className="font-mono text-sm">alternatives</code> and{" "}
              <code className="font-mono text-sm">excluded</code> servers with reasons.
            </p>
          </Section>

          <Section id="capabilities" title="Capabilities">
            <Endpoint method="GET" path="/api/capabilities" />
            <p>
              The capability taxonomy with server and tool counts. Counts include keyword matches on registry
              descriptions; functional similarity doesn&apos;t mean tools are interchangeable.
            </p>
          </Section>

          <Section id="stacks" title="Saved stacks">
            <Endpoint method="POST" path="/api/stacks" />
            <p>
              Saves a stack from the same request body. The server recomputes the manifest; it never accepts one from
              the client. The response returns <code className="font-mono text-sm">editToken</code> once: keep it to
              make revisions. Anyone with a stack&apos;s id can read it, so don&apos;t put confidential details in the
              objective.
            </p>
            <Endpoint method="GET" path="/api/stacks/{id}" />
            <Endpoint method="GET" path="/api/stacks/{id}/manifest" />
            <p>The latest manifest, as JSON or as a downloadable file.</p>
            <Endpoint method="PATCH" path="/api/stacks/{id}" />
            <p>
              Saves a new revision. Send{" "}
              <code className="font-mono text-sm">Authorization: Bearer &lt;editToken&gt;</code>; earlier revisions are
              kept.
            </p>
          </Section>

          <Section id="manifest" title="Manifest format">
            <p>
              A manifest lists the selected servers (registry name, version and endpoint), the selected tools, the
              capabilities each covers, credential references (never secrets) and a revision number. The JSON Schema is
              generated from our shared contracts:{" "}
              <a href="/schemas/stack-manifest.json" className={a}>
                /schemas/stack-manifest.json
              </a>
              .
            </p>
          </Section>

          <Section id="errors" title="Errors and limits">
            <p>
              Errors return <code className="font-mono text-sm">{`{ "error": "…" }`}</code> with a status code. Messages
              never echo your input.
            </p>
            <Table caption="Status codes">
              <THead>
                <TR>
                  <TH scope="col">Status</TH>
                  <TH scope="col">Meaning</TH>
                </TR>
              </THead>
              <TBody>
                {[
                  ["400", "Invalid JSON or fields; the message names the fields."],
                  ["401 / 403", "Missing edit token, or a token for a different stack."],
                  ["404", "No stack with that id."],
                  ["413 / 415", "Body over 16 KB, or not application/json."],
                  [
                    "429",
                    "Rate limited; see the retry-after header. 30 recommendations per minute and 20 saves per hour per client.",
                  ],
                  ["503", "The catalog isn't connected in that environment."],
                ].map(([code, meaning]) => (
                  <TR key={code}>
                    <TH scope="row" className="font-mono text-xs">
                      {code}
                    </TH>
                    <TD>{meaning}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Section>

          <Section id="data" title="Research data">
            <p>
              Every report publishes its aggregate data as CSV and JSON, linked from the report. Start with{" "}
              <Link href="/research/state-of-the-mcp-registry-december-2026" className={a}>
                the state of the Official MCP Registry
              </Link>
              .
            </p>
          </Section>

          <Section id="gateway" title="Gateway">
            <div>
              <StatusTag status="planned" />
            </div>
            <p>
              The gateway, one authenticated MCP endpoint that exposes the tools in a saved stack, is not available yet.
              Its integration guides will list only clients we have tested.{" "}
              <Link href="/early-access" className={a}>
                Join the early-access list
              </Link>
              .
            </p>
          </Section>
        </div>
      </div>
    </>
  );
}
