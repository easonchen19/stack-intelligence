import Link from "next/link";
import type { ReactNode } from "react";
import { CodeBlock } from "@/components/code/code-block";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { pct, share } from "@/content/research/registry-report-schema";
import {
  providerTotals,
  registryData,
  registryFindings,
  transportCount,
  versionQuarters,
} from "@/content/research/registry-report";
import { formatDate, formatInt } from "@/lib/format";
import { ShareBars } from "./share-bars";

export const REGISTRY_REPORT_SECTIONS = [
  { id: "findings", label: "Key findings" },
  { id: "offered", label: "How servers are offered" },
  { id: "publishers", label: "Who publishes" },
  { id: "names", label: "Names and provenance" },
  { id: "hosting", label: "Where hosted servers run" },
  { id: "change", label: "How fast it changes" },
  { id: "tools", label: "Servers, not tools" },
  { id: "implications", label: "What this means for builders" },
  { id: "methodology", label: "Methodology" },
  { id: "limitations", label: "Limitations" },
  { id: "data", label: "Data and reproduction" },
] as const;

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="display-2 scroll-mt-24 text-2xl text-balance md:text-3xl">
      {children}
    </h2>
  );
}

export function Prose({ children }: { children: ReactNode }) {
  return <div className="flex max-w-prose flex-col gap-4 text-base leading-relaxed text-text-muted">{children}</div>;
}

export const link = "font-medium text-accent-text underline underline-offset-2 hover:text-text";

export function RegistryReportBody() {
  const d = registryData;
  const active = d.totals.active;
  const remote = d.access.remote;
  const findings = registryFindings(d);
  const p = providerTotals(d);
  const sseShare = pct(share(transportCount(d, "sse"), remote));
  const topPlatforms = d.hosting.platforms.slice(0, 10);
  const leader = d.hosting.platforms[0];
  const quarters = versionQuarters(d);
  const github = d.namespaces.verification.find((v) => v.method === "github");
  const domain = d.namespaces.verification.find((v) => v.method === "domain");
  const runs = d.snapshot.runs;

  return (
    <div className="flex flex-col gap-16">
      <section aria-labelledby="findings">
        <H2 id="findings">Key findings</H2>
        <ol className="mt-6 flex flex-col divide-y divide-border border-y border-border">
          {findings.map((f, i) => (
            <li key={f.id} className="grid gap-3 py-6 sm:grid-cols-[9rem_1fr] sm:gap-6" data-testid="finding">
              <p className="display-2 text-4xl text-accent-text tabular" aria-hidden>
                {f.figure}
              </p>
              <div>
                <h3 className="text-lg font-semibold tracking-tight">
                  <span className="sr-only">Finding {i + 1}: </span>
                  {f.title}
                </h3>
                <p className="mt-2 leading-relaxed text-text-muted">{f.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="offered" className="flex flex-col gap-6">
        <H2 id="offered">How servers are offered</H2>
        <Prose>
          <p>
            A registry entry can point to a hosted endpoint that an agent connects to over HTTP, to packages that run on
            the user&apos;s own machine, or to both. Hosted endpoints dominate: {pct(share(remote, active))} of active
            servers have one, and only {pct(share(d.access.remoteAndPackages, active))} offer both options.
          </p>
        </Prose>
        <ShareBars
          title="Distribution of active servers"
          subtitle={`Share of ${formatInt(active)} active servers`}
          whole={active}
          wholeLabel="Servers"
          rows={[
            { key: "remote-only", label: "Hosted only", count: d.access.remoteOnly },
            { key: "both", label: "Hosted and package", count: d.access.remoteAndPackages },
            { key: "packages-only", label: "Package only", count: d.access.packagesOnly },
            { key: "neither", label: "Neither listed", count: d.access.neither },
          ]}
        />
        <div className="grid gap-6 lg:grid-cols-2">
          <ShareBars
            title="Transports of hosted servers"
            subtitle={`Share of ${formatInt(remote)} hosted servers; a server can list both`}
            whole={remote}
            wholeLabel="Servers"
            rows={d.transports.map((t) => ({ key: t.id, label: t.label, count: t.servers }))}
          />
          <ShareBars
            title="Package ecosystems"
            subtitle={`Share of ${formatInt(d.access.packages)} servers with packages; a server can list several`}
            whole={d.access.packages}
            wholeLabel="Servers"
            rows={d.ecosystems.map((e) => ({ key: e.id, label: e.label, count: e.servers }))}
          />
        </div>
        <Prose>
          <p>
            Only {sseShare} of hosted servers still list the legacy HTTP+SSE transport, so a client that speaks
            Streamable HTTP reaches nearly all of them. {pct(share(d.access.credentialsDeclared, active))} of active
            servers declare a secret header or environment variable. That undercounts servers that need credentials:
            servers that use OAuth declare nothing in their metadata.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="publishers" className="flex flex-col gap-6">
        <H2 id="publishers">Who publishes</H2>
        <Prose>
          <p>
            Every entry lives in a namespace the registry has verified, either through a GitHub account (
            <code className="font-mono text-sm">io.github.*</code>) or a domain. GitHub-account namespaces publish{" "}
            {pct(share(github?.servers ?? 0, active))} of active servers ({formatInt(github?.namespaces ?? 0)}{" "}
            namespaces); domain-verified namespaces publish {pct(share(domain?.servers ?? 0, active))} (
            {formatInt(domain?.namespaces ?? 0)} namespaces).
          </p>
          <p>
            Publishing is extremely uneven. Most namespaces list a single server, while{" "}
            {formatInt(d.namespaces.sizes.find((b) => b.bucket === "100+")?.namespaces ?? 0)} namespaces with 100 or
            more entries account for{" "}
            {pct(share(d.namespaces.sizes.find((b) => b.bucket === "100+")?.servers ?? 0, active))} of the registry. We
            don&apos;t judge those entries here; we note that counts of servers say little about the number of distinct
            products.
          </p>
        </Prose>
        <Table caption="Namespaces by number of active servers">
          <THead>
            <TR>
              <TH scope="col">Servers per namespace</TH>
              <TH scope="col" numeric>
                Namespaces
              </TH>
              <TH scope="col" numeric>
                Servers
              </TH>
              <TH scope="col" numeric>
                Share of servers
              </TH>
            </TR>
          </THead>
          <TBody>
            {d.namespaces.sizes.map((b) => (
              <TR key={b.bucket}>
                <TH scope="row">{b.label}</TH>
                <TD numeric>{formatInt(b.namespaces)}</TD>
                <TD numeric>{formatInt(b.servers)}</TD>
                <TD numeric>{pct(share(b.servers, active))}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </section>

      <section aria-labelledby="names" className="flex flex-col gap-6">
        <H2 id="names">Names and provenance</H2>
        <Prose>
          <p>
            We took {p.providers} well-known providers whose own server we have reviewed and counted active entries that
            use the provider&apos;s name in their server name or title, separating the provider&apos;s own namespace
            from everyone else&apos;s. Third-party entries outnumber the providers&apos; own by{" "}
            {formatInt(p.thirdParty)} to {formatInt(p.own)}.
          </p>
          <p>
            Most of these are ordinary community integrations, and some are excellent. The point is narrower: a name
            match is not a provenance signal. Check the namespace and how it was verified, which our{" "}
            <Link href="/explore" className={link}>
              explorer
            </Link>{" "}
            shows on every server.
          </p>
        </Prose>
        <Table caption="Entries using a provider's name, by publisher">
          <THead>
            <TR>
              <TH scope="col">Provider</TH>
              <TH scope="col">Provider&apos;s namespace</TH>
              <TH scope="col" numeric>
                Own entries
              </TH>
              <TH scope="col" numeric>
                Third-party entries using the name
              </TH>
            </TR>
          </THead>
          <TBody>
            {d.providers.map((row) => (
              <TR key={row.namespace}>
                <TH scope="row">{row.provider}</TH>
                <TD>
                  <Link
                    href={`/explore?ns=${encodeURIComponent(row.namespace)}`}
                    className="font-mono text-xs hover:underline"
                  >
                    {row.namespace}
                  </Link>
                </TD>
                <TD numeric>{formatInt(row.own)}</TD>
                <TD numeric>{formatInt(row.thirdParty)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </section>

      <section aria-labelledby="hosting" className="flex flex-col gap-6">
        <H2 id="hosting">Where hosted servers run</H2>
        <Prose>
          <p>
            {pct(share(d.hosting.anyListed, remote))} of hosted servers ({formatInt(d.hosting.anyListed)}) use a
            hostname on one of {d.hosting.platforms.length} developer platforms we recognise
            {leader ? (
              <>
                , led by {leader.platform} with {formatInt(leader.servers)}
              </>
            ) : null}
            . The rest use their own domains, which may still sit on the same platforms, so these shares are lower
            bounds.
          </p>
        </Prose>
        <ShareBars
          title="Hosted servers on recognisable platform hostnames"
          subtitle={`Share of ${formatInt(remote)} hosted servers, top ${topPlatforms.length} platforms`}
          whole={remote}
          wholeLabel="Servers"
          rows={topPlatforms.map((h) => ({ key: h.platform, label: h.platform, count: h.servers }))}
          footnote="Matched by hostname suffix (for example *.workers.dev). The full suffix list is in the dataset."
        />
      </section>

      <section aria-labelledby="change" className="flex flex-col gap-6">
        <H2 id="change">How fast it changes</H2>
        <Prose>
          <p>
            The registry is young and moving quickly. The chart groups active servers by the publication date of the
            version they currently list, so a server updated last week appears in the latest quarter even if it was
            first published earlier. Any catalog built on the registry has to re-sync often; ours re-syncs on every
            production deploy.
          </p>
        </Prose>
        <ShareBars
          title="Active servers by publication date of their listed version"
          subtitle={`Share of ${formatInt(active)} active servers, by calendar quarter`}
          whole={active}
          wholeLabel="Servers"
          rows={quarters.map((q) => ({ key: q.key, label: q.label, count: q.servers }))}
        />
      </section>

      <section aria-labelledby="tools" className="flex flex-col gap-6">
        <H2 id="tools">Servers, not tools</H2>
        <Prose>
          <p>
            Agents choose tools, not servers, but registry entries don&apos;t list the tools a server exposes. Comparing
            tools therefore requires observation: connecting to an endpoint and calling{" "}
            <code className="font-mono text-sm">tools/list</code>. We do that only against an approved list of official
            endpoints, with network safeguards and no credentials, and so far have observed{" "}
            {formatInt(d.tools.toolsObserved)} tools on {formatInt(d.tools.serversWithObservedTools)} server. Expanding
            observed coverage is a prerequisite for the controlled studies described in our{" "}
            <Link href="/methodology" className={link}>
              methodology
            </Link>
            .
          </p>
        </Prose>
      </section>

      <section aria-labelledby="implications" className="flex flex-col gap-6">
        <H2 id="implications">What this means for agent builders</H2>
        <ul className="flex max-w-prose list-disc flex-col gap-3 pl-5 leading-relaxed text-text-muted marker:text-text-subtle">
          <li>
            <strong className="text-text">Start from hosted endpoints on Streamable HTTP.</strong> They are the norm,
            and they avoid running third-party packages on your own machines.
          </li>
          <li>
            <strong className="text-text">Verify the namespace, not the name.</strong> A domain-verified namespace tells
            you who controls the entry; a familiar name does not.
          </li>
          <li>
            <strong className="text-text">Pin versions and re-check them.</strong> With{" "}
            {pct(share(d.recency.last30Days, active))} of entries changing within a month, yesterday&apos;s evaluation
            can describe a different server.
          </li>
          <li>
            <strong className="text-text">Treat registry text as a claim.</strong> Descriptions are self-reported; what
            a server does is only known once its tools are observed and tested.
          </li>
        </ul>
      </section>

      <section aria-labelledby="methodology" className="flex flex-col gap-6">
        <H2 id="methodology">Methodology</H2>
        <Prose>
          <p>
            <strong className="text-text">Source.</strong> The{" "}
            <a href={d.snapshot.source.url} className={link} rel="noopener">
              Official MCP Registry
            </a>{" "}
            API, read by our catalog ingestion: a full sync followed by incremental syncs, each validated, deduplicated
            to the latest version per server, and recorded with provenance. Snapshot time:{" "}
            {formatDate(d.snapshot.observedAt)} ({d.snapshot.observedAt}). Ingestion runs:{" "}
            {runs.map((r) => `#${r.id} (${r.mode}, ${formatInt(r.records)} records)`).join(", ")}.
          </p>
          <p>
            <strong className="text-text">Population.</strong> Servers whose latest version has status <em>active</em>:{" "}
            {formatInt(active)}. A further {formatInt(d.totals.deprecated)} deprecated and {formatInt(d.totals.deleted)}{" "}
            deleted entries are excluded.
          </p>
        </Prose>
        <dl className="grid max-w-prose gap-4 text-sm leading-relaxed">
          {[
            ["Hosted", "The entry lists at least one remote endpoint URL."],
            ["Package", "The entry lists at least one package (npm, PyPI, OCI, mcpb, Cargo or NuGet)."],
            [
              "Declares credentials",
              "A remote header marked secret or required, or a package environment variable marked secret.",
            ],
            [
              "Namespace and verification",
              "The prefix of the server name. io.github.* namespaces are verified GitHub accounts; others are verified domains.",
            ],
            [
              "Name use",
              "A provider's name as a whole word, case-insensitive, in the server's short name or title, outside the provider's own namespace. Providers were chosen from servers we had already reviewed, before counting.",
            ],
            [
              "Platform hostname",
              "A remote endpoint whose hostname ends in a platform's suffix. Custom domains are not attributed to any platform.",
            ],
            ["Version recency", "The registry's publication date for the version an entry currently lists."],
          ].map(([term, def]) => (
            <div key={term} className="grid gap-1 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <dt className="font-medium text-text">{term}</dt>
              <dd className="text-text-muted">{def}</dd>
            </div>
          ))}
        </dl>
        <Prose>
          <p>
            We did not connect to any listed endpoint, install any package or verify any description for this report.
            The only tool data comes from our separate, approved discovery runs.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="limitations" className="flex flex-col gap-6">
        <H2 id="limitations">Limitations</H2>
        <ul className="flex max-w-prose list-disc flex-col gap-3 pl-5 leading-relaxed text-text-muted marker:text-text-subtle">
          <li>Registry metadata is self-reported. A listed endpoint may be offline, and a description may be wrong.</li>
          <li>A namespace is not an organisation: one company can publish from several namespaces.</li>
          <li>
            Name matching is a heuristic. It misses servers that integrate a provider without naming it and counts
            unrelated uses of the same word.
          </li>
          <li>Platform attribution only sees hostnames, so it undercounts servers on custom domains.</li>
          <li>
            This is one snapshot of a fast-moving registry. Figures will differ from our homepage, which uses an earlier
            snapshot.
          </li>
        </ul>
      </section>

      <section aria-labelledby="data" className="flex flex-col gap-6">
        <H2 id="data">Data and reproduction</H2>
        <Prose>
          <p>
            The aggregate tables behind every figure are published as{" "}
            <a href={`/research/${d.id}.csv`} className={link} download>
              CSV
            </a>{" "}
            and{" "}
            <a href={`/research/${d.id}.json`} className={link} download>
              JSON
            </a>
            . They contain counts only: no endpoint URLs and no publisher contact details.
          </p>
          <p>
            The source is public. Every entry counted here can be read from the{" "}
            <a href={d.snapshot.source.url} className={link} rel="noopener noreferrer">
              Official MCP Registry API
            </a>
            , using the definitions in the methodology above. With our ingestion code, the whole dataset is rebuilt from
            a local copy of the catalog:
          </p>
        </Prose>
        <CodeBlock
          language="bash"
          code={[
            "scripts/dev-db.sh start",
            "export DATABASE_URL=postgres://postgres@127.0.0.1:54329/stack_intel",
            "pnpm --filter web catalog migrate",
            "pnpm --filter web catalog sync --full",
            "pnpm --filter web research:registry",
          ].join("\n")}
        />
        <Prose>
          <p>
            A new sync produces a newer snapshot, so your figures will differ slightly from ours. The dataset records
            the exact ingestion runs and snapshot time it was built from.
          </p>
        </Prose>
      </section>
    </div>
  );
}
