import { CodeBlock } from "@/components/code/code-block";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatTokens, hitRate, sweepAt, tokenIncrease, toolDiscovery } from "@/content/research/tool-discovery-report";
import { formatInt } from "@/lib/format";
import { H2, link, Prose } from "./registry-report-body";
import { ShareBars } from "./share-bars";

export const TOOL_DISCOVERY_REPORT_SECTIONS = [
  { id: "findings", label: "Key findings" },
  { id: "pipeline", label: "From intent to tool execution" },
  { id: "shortlist", label: "Coverage versus context" },
  { id: "metadata", label: "Metadata makes a difference" },
  { id: "implications", label: "What the results mean" },
  { id: "methodology", label: "Methodology" },
  { id: "limitations", label: "Limitations" },
  { id: "data", label: "Data and reproduction" },
  { id: "next", label: "Next research step" },
  { id: "references", label: "References" },
] as const;

const PIPELINE = [
  ["Discover", "Locate configured or available integrations through registries, documentation or host catalogs."],
  [
    "Filter & enumerate",
    "Apply host policy, connection and permission requirements; obtain advertised definitions (tools/list).",
  ],
  [
    "Retrieve (optional)",
    "Rank eligible candidates with lexical, dense, hybrid or other retrieval. Some runtimes expose all tools.",
  ],
  [
    "Select & generate",
    "A model conditions on the exposed tools and generates a structured call or abstains. The host may restrict selection.",
  ],
  ["Validate & execute", "Validate arguments, authorization and budget; invoke tools/call or an equivalent API."],
  ["Evaluate & repeat", "Return results or errors to the model; retrieve again, retry safely, or finish the task."],
] as const;

const REFERENCES = [
  ["AutomateLab — MCP Servers Tool Catalog", "https://huggingface.co/datasets/automatelab/mcp-servers-tool-catalog"],
  ["Official MCP Registry", "https://registry.modelcontextprotocol.io/"],
  ["MCP TypeScript SDK — calling tools", "https://ts.sdk.modelcontextprotocol.io/v2/clients/calling"],
  ["OpenAI — tool search", "https://developers.openai.com/api/docs/guides/tools-tool-search"],
  ["Anthropic — tool search", "https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool"],
] as const;

export function ToolDiscoveryReportBody() {
  const d = toolDiscovery;
  const tasks = d.design.tasks;
  const k10 = sweepAt(10);
  const k20 = sweepAt(20);
  const k50 = sweepAt(50);
  const nameOnly = d.metadata.rows.find((r) => r.key === "name")!;
  const described = d.metadata.rows.find((r) => r.key === "name_description")!;

  const findings = [
    {
      id: "context",
      figure: `+${tokenIncrease(10, 20)}`,
      title: "Twice the shortlist, no more intended targets",
      body: `Doubling the name-and-description BM25 shortlist from 10 to 20 raised the median serialized definition footprint from ${formatTokens(k10.medianDefinitionTokens)} to ${formatTokens(k20.medianDefinitionTokens)} tokens, while the target-hit count stayed at ${k20.targetsFound} of ${tasks}.`,
    },
    {
      id: "coverage",
      figure: `${k50.targetsFound}/${tasks}`,
      title: "Larger shortlists can still recover targets",
      body: `At K = 50 the shortlist found ${k50.targetsFound} of ${tasks} intended targets (${hitRate(k50.targetsFound)}), at a median of ${formatTokens(k50.medianDefinitionTokens)} definition tokens. There is no universally optimal K.`,
    },
    {
      id: "metadata",
      figure: `${nameOnly.targetsFound} vs ${described.targetsFound}`,
      title: "Tool names alone retrieve poorly",
      body: `Indexing tool names only put ${nameOnly.targetsFound} of ${tasks} targets in the top ${d.metadata.k} (${hitRate(nameOnly.targetsFound)}); indexing descriptions raised that to ${described.targetsFound} (${hitRate(described.targetsFound)}). Adding package names did not change the top-${d.metadata.k} result.`,
    },
  ];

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
        <p className="mt-4 max-w-prose text-sm leading-relaxed text-text-subtle">
          These results describe lexical retrieval and serialized schema exposure, not actual agent selection accuracy,
          latency or billed costs. No upstream tool or model was invoked.
        </p>
      </section>

      <section aria-labelledby="pipeline" className="flex flex-col gap-6">
        <H2 id="pipeline">From intent to tool execution</H2>
        <Prose>
          <p>
            Between a user&apos;s intent and a tool call sit several distinct stages. This study measures only the
            third: how well retrieval puts the intended tool in front of the model, and how much definition text that
            costs.
          </p>
        </Prose>
        <ol className="grid gap-3 sm:grid-cols-2">
          {PIPELINE.map(([title, body], i) => (
            <li key={title} className="flex gap-3 rounded-lg border border-border bg-surface p-4">
              <span
                aria-hidden
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-xs font-semibold text-accent-fg"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold tracking-tight">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="shortlist" className="flex flex-col gap-6">
        <H2 id="shortlist">Coverage versus context</H2>
        <Prose>
          <p>
            For each of the {tasks} known-target tasks we ranked all {formatInt(d.inventory.toolDefinitions)} tool
            definitions by BM25 over names and descriptions, then cut the ranking at six shortlist sizes (K). Hit@K
            counts whether the predefined package/tool appears among the first K positive matches; the definition
            footprint is the sum of the serialized definition tokens of those matches, summarized by the median across
            tasks.
          </p>
        </Prose>
        <ShareBars
          title="Known-target discovery by shortlist size"
          subtitle={`Intended targets found, of ${tasks} tasks (name + description index)`}
          rows={d.sweep.rows.map((r) => ({ key: `k${r.k}`, label: `K = ${r.k}`, count: r.targetsFound }))}
          whole={tasks}
          wholeLabel="Targets found"
          dataClass="controlled_experiment"
          footnote="Offline observations. Hit@K counts a predefined target in the shortlist; other tools may also be suitable."
        />
        <Table caption="Shortlist size, targets found and definition footprint (name + description index)">
          <THead>
            <TR>
              <TH scope="col">K</TH>
              <TH scope="col" numeric>
                Targets found
              </TH>
              <TH scope="col" numeric>
                Hit@K
              </TH>
              <TH scope="col" numeric>
                Median definition tokens
              </TH>
            </TR>
          </THead>
          <TBody>
            {d.sweep.rows.map((r) => (
              <TR key={r.k}>
                <TH scope="row">{r.k}</TH>
                <TD numeric>
                  {r.targetsFound}/{tasks}
                </TD>
                <TD numeric>{hitRate(r.targetsFound)}</TD>
                <TD numeric>{formatTokens(r.medianDefinitionTokens)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Prose>
          <p>
            Example: for &ldquo;Find recent articles and news on the internet,&rdquo; the expected{" "}
            <code className="font-mono text-sm text-text">brave_web_search</code> ranked seventh. Other higher-ranked
            search tools may satisfy the task; no provider execution was attempted.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="metadata" className="flex flex-col gap-6">
        <H2 id="metadata">Metadata makes a difference</H2>
        <Prose>
          <p>
            We reran the same tasks with four indexed-field configurations. What a tool&apos;s definition says matters
            more than what it is called.
          </p>
        </Prose>
        <ShareBars
          title={`Hit@${d.metadata.k} by indexed fields`}
          subtitle={`Intended targets in the top ${d.metadata.k}, of ${tasks} tasks`}
          rows={d.metadata.rows.map((r) => ({ key: r.key, label: r.label, count: r.targetsFound }))}
          whole={tasks}
          wholeLabel="Target hits"
          dataClass="controlled_experiment"
        />
      </section>

      <section aria-labelledby="implications" className="flex flex-col gap-6">
        <H2 id="implications">What the results mean</H2>
        <Prose>
          <p>
            <strong className="font-semibold text-text">For agent builders:</strong> evaluate the trade-off between
            coverage and context. Adaptive shortlist sizes, fallback discovery and improved retrieval are worth testing.
            A larger shortlist can recover additional targets, as K = 50 demonstrates; there is no universally optimal
            K.
          </p>
          <p>
            <strong className="font-semibold text-text">For software publishers:</strong> use precise action-oriented
            names and descriptions that connect genuine user intent with scope, constraints and outputs. Make
            integration and authorization reliable. Measure discovery, eligibility, selection, argument validity and
            successful execution separately. No metadata guarantees adoption.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="methodology" className="flex flex-col gap-6">
        <H2 id="methodology">Methodology</H2>
        <Prose>
          <p>
            The input is the historical{" "}
            <a href={d.source.url} className={link} rel="noopener noreferrer">
              AutomateLab MCP Servers Tool Catalog
            </a>{" "}
            export: {formatInt(d.inventory.toolDefinitions)} definitions, {formatInt(d.inventory.packageNames)} package
            names and {formatInt(d.inventory.serializedDefinitionTokens)} serialized definition tokens. Token counts use
            the original analyzer&apos;s <code className="font-mono text-sm text-text">{d.inventory.tokenizer}</code>{" "}
            encoding.
          </p>
          <p>
            We reranked the same {tasks} manually authored known-target tasks across {d.design.configurations} metadata
            configurations, using BM25 (k1 = {d.design.retriever.k1}, b = {d.design.retriever.b}), lowercase
            alphanumeric tokens, positive scores only and stable package/name/fingerprint tie ordering. Six shortlist
            sizes yield {d.design.rankings} rankings and {d.design.observations} correlated observations. A separate
            provider-constrained phrasing of each task gives {d.design.pilotObservations} original-pilot observations
            across four configurations.
          </p>
          <p>
            Building JaguarAI motivated this investigation into the infrastructure between user intent and tool
            execution. The study uses public MCP catalog data, not JaguarAI production traces.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="limitations" className="flex flex-col gap-6">
        <H2 id="limitations">Limitations</H2>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li>
            The snapshot is historical and includes successfully introspected packages, not all live MCP services.
          </li>
          <li>
            Queries were authored with known targets, not randomly sampled; other relevant tools were not exhaustively
            labeled.
          </li>
          <li>Reused queries and shortlist sizes are correlated.</li>
          <li>BM25 scores are not model-selection probabilities.</li>
          <li>Token sums exclude wrappers, instructions, caching, discovery calls and actual billing.</li>
          <li>No upstream tool or model was invoked. JaguarAI logs were not used.</li>
        </ul>
      </section>

      <section aria-labelledby="data" className="flex flex-col gap-6">
        <H2 id="data">Data and reproduction</H2>
        <Prose>
          <p>
            The{" "}
            <a href={`/research/${d.id}.pdf`} className={link} download>
              technical note (PDF, v{d.version})
            </a>{" "}
            and the aggregate tables behind every figure (
            <a href={`/research/${d.id}.csv`} className={link} download>
              CSV
            </a>
            ,{" "}
            <a href={`/research/${d.id}.json`} className={link} download>
              JSON
            </a>
            ) are published here. The research scripts and the tool inventory generated from the AutomateLab catalog are
            not published on this site yet. With them, the benchmark reruns as:
          </p>
        </Prose>
        <CodeBlock
          language="bash"
          code={[
            "python run_study.py --inventory tool_inventory.csv --out results",
            "python shortlist_sweep.py --inventory tool_inventory.csv --out results",
          ].join("\n")}
        />
        <Prose>
          <p>
            Verify the inventory&apos;s SHA-256 fingerprint before comparing aggregates:{" "}
            <code className="font-mono text-xs break-all text-text">{d.inventory.sha256}</code>. Both experiments were
            rerun for this release; aggregate results matched the saved outputs.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="next" className="flex flex-col gap-6">
        <H2 id="next">Next research step</H2>
        <Prose>
          <p>
            Run a controlled selection pilot with baseline, unrelated distractors, similar wrong-scope tools and valid
            alternatives. Then evaluate actual fixture execution, argument correctness, task success, model tokens,
            latency and cost per verified success. The live model pilot has not been executed.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="references" className="flex flex-col gap-6">
        <H2 id="references">References</H2>
        <ol className="flex max-w-prose list-decimal flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          {REFERENCES.map(([label, href]) => (
            <li key={href}>
              <a href={href} className={link} rel="noopener noreferrer">
                {label}
              </a>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
