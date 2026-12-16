import Link from "next/link";
import { ChartFrame } from "@/components/charts/chart-frame";
import { RankedBarChart } from "@/components/charts/ranked-bar-chart";
import { CodeBlock } from "@/components/code/code-block";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  capabilityIntelligence,
  parentLabel,
  pct1,
  pp,
  retrievalRow,
} from "@/content/research/capability-intelligence-report";
import { formatInt } from "@/lib/format";
import { site } from "@/lib/site";
import { H2, link, Prose } from "./registry-report-body";
import { ShareBars } from "./share-bars";

const SELECTION_NOTE = "/research/how-an-ai-agent-chooses-between-look-alike-tools";

export const CAPABILITY_INTELLIGENCE_REPORT_SECTIONS = [
  { id: "findings", label: "Key findings" },
  { id: "sources", label: "Data we used" },
  { id: "supply", label: "What exists" },
  { id: "demand", label: "What tasks need" },
  { id: "alignment", label: "Where they meet" },
  { id: "discovery", label: "Finding the right tool" },
  { id: "selection", label: "Model selection" },
  { id: "limitations", label: "Limitations" },
  { id: "reproduce", label: "Data and reproduction" },
  { id: "references", label: "Sources and attribution" },
] as const;

/** Short names for chart axes; the tables carry the full method labels. */
const SHORT: Record<string, string> = {
  capability_aware: "Capability-aware",
  hybrid: "Hybrid",
  bm25_name_desc: "BM25 name+desc",
  bm25_name_desc_schema: "BM25 +schema",
  bm25_desc: "BM25 desc",
  popularity_dev: "Popularity prior",
  bm25_name: "BM25 name",
  semantic: "Embeddings",
  keyword: "Keyword",
  random: "Random",
};

const STREAMS: Record<string, string> = {
  automatelab_bd2ded9d: "AutomateLab catalog",
  histor_api: "HISTOR API",
  mra_glama_reported: "MRA via Glama",
  mra_probe: "MRA, introspected",
  neuronto_ard: "Neuronto verified",
};

/** What each source contributed. Editorial, keyed by the lab's source id. */
const ROLE: Record<string, string> = {
  mcp_atlas: "Demand: 500 realistic multi-step tasks with enabled tools and reference solutions",
  automatelab_bd2ded9d: "Supply: tool definitions; continuity with the earlier study",
  neuronto_ard: "Supply: tool definitions",
  cohere_ate: "Demand: task phrasing and tool use, analysis only",
  mcp_research_alliance: "Supply: introspected and third-party-reported tool definitions",
  glama: "Not collected (needs an API key); its data reaches this study only through the MCP Research Alliance",
  histor: "Change over time: which servers' tool sets changed",
  official_registry: "Identifiers and publishers for entity resolution",
  histor_api: "Supply: tool sets for the packages MCP-Atlas runs",
};

const SOURCE_LINKS: Record<string, string> = {
  mcp_atlas: "https://huggingface.co/datasets/ScaleAI/MCP-Atlas",
  automatelab_bd2ded9d: "https://huggingface.co/datasets/automatelab/mcp-servers-tool-catalog",
  neuronto_ard: "https://huggingface.co/datasets/AgenticResourceDiscovery/verified-mcp-tools",
  cohere_ate: "https://huggingface.co/datasets/CohereLabs/ATE",
  mcp_research_alliance: "https://huggingface.co/datasets/mcp-research-alliance/mcp-ecosystem",
  glama: "https://glama.ai/mcp/reference",
  histor: "https://huggingface.co/datasets/alexar76/histor-mcp-tool-definitions",
  official_registry: "https://registry.modelcontextprotocol.io/",
  histor_api: "https://histor.modelmarket.dev/datasets/",
};

const REDISTRIBUTION: Record<string, string> = {
  allowed_with_attribution: "Yes, with attribution",
  identifiers_only: "Identifiers only",
  not_allowed: "No",
};

const records = (n: number | null) => (n === null ? "—" : n === 0 ? "None used" : formatInt(n));

export function CapabilityIntelligenceReportBody() {
  const d = capabilityIntelligence;
  const { supply: s, demand: m, alignment: a, retrieval: r } = d;
  const best = r.k10[0]!;
  const random = retrievalRow(r.k10, "random");
  const bestC = retrievalRow(r.catalog.k10, best.method);
  const h2 = r.hypotheses.find((h) => h.id === "H2")!;
  const popularity20 = retrievalRow(r.k20, "popularity_dev");
  const bestPrompt20 = r.k20.find((x) => x.method !== "popularity_dev")!;
  const repoRoot = d.repository.split("/tree/")[0]!;
  const labPath = d.repository.split("/tree/main/")[1] ?? "research/agent-capability-lab";

  const findings = [
    {
      id: "utilization",
      figure: `${m.medianUniqueReferenceTools} of ${m.medianEnabledTools}`,
      title: "Tasks use a small part of the tools they're given",
      body: `In the median MCP-Atlas task the reference solution calls ${m.medianUniqueReferenceTools} distinct tools out of ${m.medianEnabledTools} enabled (mean utilization ${pct1(m.meanUtilization)}, 95% CI ${pct1(m.utilizationLow)}–${pct1(m.utilizationHigh)}). ${formatInt(m.toolsNeverCalled)} of the ${formatInt(m.enabledToolUniverse)} enabled tools are never called.`,
    },
    {
      id: "composition",
      figure: pct1(m.crossServerTasks / m.tasks),
      title: "Real tasks combine servers",
      body: `${formatInt(m.crossServerTasks)} of ${formatInt(m.tasks)} reference solutions call tools from more than one server, and ${formatInt(m.valueFlowTasks)} pass a value from one call into a later one. That reflects how the benchmark was built, but it means single-tool rankings miss most of the work.`,
    },
    {
      id: "retrieval",
      figure: pct1(best.recall),
      title: "The best retriever finds under a third of the right tools",
      body: `Among the ${formatInt(r.inventoryTools)} tools MCP-Atlas exposes, the best method (${best.label}) puts ${pct1(best.recall)} of a task's reference tools in its top 10 (95% CI ${pct1(best.recallLow)}–${pct1(best.recallHigh)}); random choice gets ${pct1(random.recall)}. Embeddings alone did worse than BM25 (${pp(h2.diff)}).`,
    },
    {
      id: "scale",
      figure: `${pct1(best.recall)} → ${pct1(bestC.recall)}`,
      title: "Retrieval collapses at catalog scale",
      body: `Searching all ${formatInt(r.catalog.definitions)} observed definitions instead of ${formatInt(r.inventoryTools)} benchmark tools drops the same method's recall@10 to ${pct1(bestC.recall)}. ${pct1(bestC.unjudgedShare)} of what it shows was never judged, so some may be valid substitutes: treat this as a lower bound.`,
    },
    {
      id: "duplication",
      figure: pct1(s.identitiesSharingDefinition / s.identitiesFingerprinted),
      title: "About one tool in ten shares its exact definition",
      body: `${formatInt(s.observedToolRecords)} observed tool records resolve to ${formatInt(s.toolIdentities)} tool identities and ${formatInt(s.uniqueDefinitions)} unique definitions. ${formatInt(s.identitiesSharingDefinition)} identities share their exact definition with at least one other.`,
    },
    {
      id: "change",
      figure: pct1(s.changedShare),
      title: "Tool sets change without a version bump",
      body: `${formatInt(s.serversChanged)} of ${formatInt(s.serversObservedTwice)} servers observed more than once changed their tool set during the observation window, and ${pct1(s.changesWithoutVersionChange)} of those changes came with no change in the server's version.`,
    },
  ];

  const streamRows = s.streams.map((x) => ({
    key: x.stream,
    label: STREAMS[x.stream] ?? x.stream,
    count: x.toolRecords,
  }));

  return (
    <div className="flex flex-col gap-16">
      <section aria-labelledby="findings">
        <H2 id="findings">Key findings</H2>
        <ol className="mt-6 flex flex-col divide-y divide-border border-y border-border">
          {findings.map((f, i) => (
            <li key={f.id} className="grid gap-3 py-6 sm:grid-cols-[11rem_1fr] sm:gap-6" data-testid="finding">
              <p className="display-2 text-3xl text-accent-text tabular sm:text-4xl" aria-hidden>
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
          Every figure comes from public datasets processed offline. No MCP tool, server or language model was run for
          this report. The model-in-the-loop experiments designed here were run afterwards and are reported in{" "}
          <Link href={SELECTION_NOTE} className={link}>
            a separate note
          </Link>
          .
        </p>
      </section>

      <section aria-labelledby="sources" className="flex flex-col gap-6">
        <H2 id="sources">Data we used</H2>
        <Prose>
          <p>
            We treated every advertised count as a claim to check. Each source was downloaded at a pinned revision and
            verified by checksum; the counts below are what we observed, not what the dataset card says. Two sources
            can&apos;t be redistributed: we use them for analysis and publish only aggregate counts derived from them.
          </p>
        </Prose>
        <Table caption="Datasets collected, revisions, records used and redistribution terms">
          <THead>
            <TR>
              <TH scope="col">Source and revision</TH>
              <TH scope="col">Used for</TH>
              <TH scope="col" numeric>
                Tool records
              </TH>
              <TH scope="col" numeric>
                Tasks
              </TH>
              <TH scope="col">Redistribution</TH>
            </TR>
          </THead>
          <TBody>
            {d.sources.map((src) => (
              <TR key={src.id}>
                <TD className="min-w-56">
                  <a href={SOURCE_LINKS[src.id]} className={link} rel="noopener noreferrer">
                    {src.name}
                  </a>
                  <span className="mt-1 block font-mono text-xs text-text-subtle">
                    {src.status === "collected" ? `rev ${src.revision}` : "Not collected"}
                  </span>
                </TD>
                <TD className="min-w-56">{ROLE[src.id] ?? "—"}</TD>
                <TD numeric>{records(src.toolRecords)}</TD>
                <TD numeric>{records(src.taskRecords)}</TD>
                <TD>{REDISTRIBUTION[src.redistribution]}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <p className="max-w-prose text-sm leading-relaxed text-text-subtle">
          Tool records are rows as loaded, before deduplication. The MCP Research Alliance count includes rows it
          reports from the Glama directory; we count those but don&apos;t republish their text.
        </p>
      </section>

      <section aria-labelledby="supply" className="flex flex-col gap-6">
        <H2 id="supply">What exists: the supply side</H2>
        <Prose>
          <p>
            Across the tool-definition sources we observed {formatInt(s.observedToolRecords)} tool records from{" "}
            {formatInt(s.serverProjectsWithTools)} server projects by {formatInt(s.providersWithObservedTools)}{" "}
            providers. A record is one sighting; an identity is one tool of one server; a definition is the exact name,
            description and input schema. Records narrow to {formatInt(s.toolIdentities)} identities and{" "}
            {formatInt(s.uniqueDefinitions)} unique definitions. Sources are linked on exact keys only, so the same tool
            seen under two different names counts twice.
          </p>
          <p>
            The median definition is {formatInt(s.medianDefinitionTokens)} tokens. A rule-based capability taxonomy
            classified {pct1(1 - s.unclassifiedShare)} of identities; the rest had no lexical match and stay
            &ldquo;unclassified&rdquo; rather than being guessed.
          </p>
        </Prose>
        <ShareBars
          title="Where the observed tool records come from"
          subtitle={`Share of ${formatInt(s.observedToolRecords)} tool records, by source stream`}
          rows={streamRows}
          whole={s.observedToolRecords}
          wholeLabel="Tool records"
          dataClass="observed_public_config"
          footnote="MRA is the MCP Research Alliance dataset. Its rows via Glama are tool lists the Glama directory reported, not tools anyone introspected; we count them but don't republish their text."
        />
      </section>

      <section aria-labelledby="demand" className="flex flex-col gap-6">
        <H2 id="demand">What tasks need: the demand side</H2>
        <Prose>
          <p>
            Scale AI&apos;s MCP-Atlas gives {formatInt(m.tasks)} realistic tasks, each with the tools an agent is
            allowed to use and one reference solution. The median task enables {m.medianEnabledTools} tools on{" "}
            {m.medianEnabledServers} servers and is solved in {m.medianReferenceCalls} calls to{" "}
            {m.medianUniqueReferenceTools} distinct tools.
          </p>
          <p>
            Calls are concentrated: the top 10% of tools account for {pct1(m.top10pctShareOfCalls)} of all{" "}
            {formatInt(m.totalCalls)} reference calls (Gini {m.giniCalls.toFixed(2)}). The {formatInt(m.tasks)} tasks
            use {formatInt(m.distinctCapabilityStacks)} distinct combinations of capabilities. These are benchmark
            reference solutions, not market usage: one valid solution per task, written by the benchmark authors.
          </p>
        </Prose>
        <ShareBars
          title="What MCP-Atlas tasks need"
          subtitle={`Tasks whose reference solution uses each capability area, of ${formatInt(m.tasks)} tasks`}
          rows={m.intentions.map((x) => ({ key: x.parent, label: parentLabel(x.parent), count: x.tasks }))}
          whole={m.tasks}
          wholeLabel="Tasks"
          dataClass="observed_public_config"
          footnote="A task counts once in every area its reference tools fall into, so shares add up to more than 100%. Unclassified: no lexical rule matched the tool."
        />
      </section>

      <section aria-labelledby="alignment" className="flex flex-col gap-6">
        <H2 id="alignment">Where supply meets demand</H2>
        <Prose>
          <p>
            We matched the {formatInt(a.referencedTools)} tools that MCP-Atlas reference solutions call to the observed
            supply. A verified match means the benchmark&apos;s server resolved to a catalog project on strong evidence
            and the same tool name was observed there; a candidate is the same with a weaker project link; server only
            means we found the project but not that tool.
          </p>
          <p>
            {a.leavesWithoutSupply === 0
              ? `Every one of the ${formatInt(a.leavesDemanded)} fine-grained capabilities the tasks need has observed supply`
              : `${a.leavesWithoutSupply} of the ${formatInt(a.leavesDemanded)} fine-grained capabilities the tasks need have no observed supply`}
            , with a median of {formatInt(a.medianProvidersPerLeaf)} providers each. The bottleneck is not whether a
            capability exists but which of hundreds of alternatives to pick.
          </p>
        </Prose>
        <ShareBars
          title="Reference tools found in the observed supply"
          subtitle={`Match class, of ${formatInt(a.referencedTools)} tools called by reference solutions`}
          rows={[
            { key: "verified", label: "Verified identity", count: a.verified },
            { key: "candidate", label: "Candidate identity", count: a.candidate },
            { key: "server", label: "Server only", count: a.serverOnly },
            { key: "unmatched", label: "Not found", count: a.unmatched },
          ]}
          whole={a.referencedTools}
          wholeLabel="Tools"
          dataClass="observed_public_config"
          footnote="Entity resolution is automated; a review sample is published for independent checking."
        />
      </section>

      <section aria-labelledby="discovery" className="flex flex-col gap-6">
        <H2 id="discovery">Finding the right tool</H2>
        <Prose>
          <p>
            For {formatInt(r.evalTasks)} held-out tasks we ranked the {formatInt(r.inventoryTools)} MCP-Atlas tools with
            ten methods and checked how many of each task&apos;s reference tools reached the top K. Methods and
            hypotheses were fixed on 100 separate development tasks before the held-out run. A reference tool is one
            correct answer; other tools in the shortlist may also work, so these are known-reference measures.
          </p>
        </Prose>
        <ChartFrame
          title="Reference tools found in the top 10"
          subtitle={`Mean recall@10 over ${formatInt(r.evalTasks)} held-out tasks, with 95% bootstrap intervals`}
          dataClass="controlled_experiment"
          footnote="Offline retrieval over tool definitions; no model chose or called a tool."
          table={{
            columns: [
              { label: "Method" },
              { label: "Recall@10", numeric: true },
              { label: "95% CI", numeric: true },
              { label: "Hit@10", numeric: true },
              { label: "All found@10", numeric: true },
              { label: "Mean tokens@10", numeric: true },
            ],
            rows: r.k10.map((x) => [
              x.label,
              pct1(x.recall),
              `${pct1(x.recallLow)}–${pct1(x.recallHigh)}`,
              pct1(x.hit),
              pct1(x.completeCoverage),
              formatInt(Math.round(x.meanTokens)),
            ]),
          }}
        >
          <RankedBarChart
            valueLabel="Recall@10"
            data={r.k10.map((x) => ({
              key: x.method,
              label: SHORT[x.method] ?? x.method,
              value: x.recall,
              ci95: [x.recallLow, x.recallHigh],
              n: x.tasks,
            }))}
          />
        </ChartFrame>
        <Prose>
          <p>
            Hit@10 (at least one reference tool shown) is much higher than recall: the best method shows at least one
            for {pct1(best.hit)} of tasks but all of them for only {pct1(best.completeCoverage)}. Multi-tool tasks need
            more than a good first result.
          </p>
        </Prose>
        <Table caption="Pre-registered comparisons on held-out tasks (paired bootstrap, Holm-corrected)">
          <THead>
            <TR>
              <TH scope="col">Hypothesis</TH>
              <TH scope="col">Comparison</TH>
              <TH scope="col" numeric>
                Difference
              </TH>
              <TH scope="col" numeric>
                95% CI
              </TH>
              <TH scope="col" numeric>
                Holm p
              </TH>
              <TH scope="col">Result</TH>
            </TR>
          </THead>
          <TBody>
            {r.hypotheses.map((h) => (
              <TR key={h.id}>
                <TH scope="row">{h.id}</TH>
                <TD>
                  {h.aLabel} vs {h.bLabel}, {h.metric}
                </TD>
                <TD numeric>{pp(h.diff)}</TD>
                <TD numeric>
                  {pp(h.ciLow)} to {pp(h.ciHigh)}
                </TD>
                <TD numeric>{h.pHolm < 0.001 ? "<0.001" : h.pHolm.toFixed(3)}</TD>
                <TD>{h.supported ? "Supported" : h.diff < 0 && h.ciHigh < 0 ? "Reversed" : "Not supported"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Prose>
          <p>
            Two results cut against common assumptions. Embeddings alone ranked worse than BM25 over names, descriptions
            and schemas (H2 reversed). And a simple popularity prior, which ranks tools by how often they were called in
            the development tasks, beat every method that reads the task at K = 20 ({pct1(popularity20.recall)} against{" "}
            {pct1(bestPrompt20.recall)} for {bestPrompt20.label}). That comparison was exploratory, and it works because
            benchmark tasks reuse a small set of tools, not because popularity understands the task.
          </p>
        </Prose>

        <h3 className="mt-4 text-xl font-semibold tracking-tight">From 220 tools to the whole catalog</h3>
        <Prose>
          <p>
            An agent choosing from a real catalog faces far more candidates than a benchmark exposes. For the{" "}
            {formatInt(r.catalog.tasksWithMappedReference)} tasks with at least one reference tool we could find in the
            observed catalog, we reran retrieval over all {formatInt(r.catalog.definitions)} definitions. This
            comparison was exploratory.
          </p>
        </Prose>
        <Table caption="Recall@10 against the benchmark inventory and against the whole observed catalog">
          <THead>
            <TR>
              <TH scope="col">Method</TH>
              <TH scope="col" numeric>
                {formatInt(r.inventoryTools)} tools
              </TH>
              <TH scope="col" numeric>
                {formatInt(r.catalog.definitions)} definitions
              </TH>
              <TH scope="col" numeric>
                Unjudged in top 10
              </TH>
            </TR>
          </THead>
          <TBody>
            {r.catalog.k10.map((c) => {
              const b = r.k10.find((x) => x.method === c.method);
              return (
                <TR key={c.method}>
                  <TD>{c.label}</TD>
                  <TD numeric>{b ? pct1(b.recall) : "—"}</TD>
                  <TD numeric>
                    {pct1(c.recall)}{" "}
                    <span className="text-text-subtle">
                      ({pct1(c.recallLow)}–{pct1(c.recallHigh)})
                    </span>
                  </TD>
                  <TD numeric>{pct1(c.unjudgedShare)}</TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
        <p className="max-w-prose text-sm leading-relaxed text-text-subtle">
          &ldquo;Unjudged&rdquo; candidates are tools nobody labelled for that task. Many are near-duplicates or
          alternatives of the reference tool, so the catalog-scale recall understates usefulness. It does show that a
          ranking which looks reasonable over a curated set says little about a catalog of this size.
        </p>
      </section>

      <section aria-labelledby="selection" className="flex flex-col gap-6">
        <H2 id="selection">Model selection: measured separately</H2>
        <Prose>
          <p>
            Retrieval decides what a model sees; it doesn&apos;t tell us what the model picks. Three model-in-the-loop
            experiments are fully specified and their request plans are committed with the code: how selection degrades
            as similar distractors are added (E08), which parts of a tool definition matter (E09), and which exposure
            strategy works best (E10).
          </p>
          <p>
            They have since been run, and the results are in{" "}
            <Link href={SELECTION_NOTE} className={link}>
              How an AI agent chooses between look-alike tools
            </Link>
            . The figures on this page still include no model behaviour: read them as what retrieval surfaces, not as
            how well an agent selects tools.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="limitations" className="flex flex-col gap-6">
        <H2 id="limitations">Limitations</H2>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li>
            Demand comes from one benchmark. MCP-Atlas tasks were written to exercise many servers, which inflates
            cross-server composition and concentrates calls on the tools the authors chose.
          </li>
          <li>
            Each task has one reference solution. Recall counts the tools that solution used; a different valid solution
            would score lower without being wrong.
          </li>
          <li>
            Supply is what public datasets observed, not every MCP server in existence. About half of observed records
            are third-party reports rather than introspection.
          </li>
          <li>
            Sources are linked on exact keys. Fuzzy matching would merge more identities and change the duplication
            figures.
          </li>
          <li>
            The capability taxonomy is rule-based and leaves {pct1(s.unclassifiedShare)} of identities unclassified. Its
            precision, and the entity matches, need the human review the published samples are for.
          </li>
          <li>Token counts measure definition text only, not prompts, caching or billing.</li>
          <li>No MCP tool, server or model was executed. No JaguarAI or {site.name} production data was used.</li>
        </ul>
      </section>

      <section aria-labelledby="reproduce" className="flex flex-col gap-6">
        <H2 id="reproduce">Data and reproduction</H2>
        <Prose>
          <p>
            The{" "}
            <a href={`/research/${d.id}-dashboard.html`} className={link}>
              interactive dashboard
            </a>{" "}
            has every chart with its data, review samples and the full findings ledger. The aggregate tables behind this
            page are published as{" "}
            <a href={`/research/${d.id}.csv`} className={link} download>
              CSV
            </a>{" "}
            and{" "}
            <a href={`/research/${d.id}.json`} className={link} download>
              JSON
            </a>
            . The{" "}
            <a href={d.repository} className={link} rel="noopener noreferrer">
              code, full written report and tests
            </a>{" "}
            are on GitHub. Downloads are pinned and checksum-verified, and sources that can&apos;t be redistributed are
            fetched from their publishers, not from us.
          </p>
        </Prose>
        <CodeBlock
          language="bash"
          code={[
            `git clone ${repoRoot}.git`,
            `cd ${repoRoot.split("/").pop()}/${labPath}`,
            "uv venv && uv pip sync requirements.lock",
            "python run.py collect      # pinned revisions, SHA-256 verified (about 1.2 GB)",
            "python run.py normalize",
            "python run.py embed        # local embedding model on CPU, about 40 min",
            "python run.py experiments",
            "python run.py validate",
            "python run.py report",
          ].join("\n")}
        />
        <Prose>
          <p>
            These results were generated from commit{" "}
            <code className="font-mono text-xs break-all text-text">{d.codeCommit.slice(0, 12)}</code>. Every headline
            number was recomputed by an independent query path before publication; the dashboard marks each
            finding&apos;s validation status.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="references" className="flex flex-col gap-6">
        <H2 id="references">Sources and attribution</H2>
        <Prose>
          <p>
            This report uses data licensed under CC BY 4.0 from Scale AI (MCP-Atlas), AutomateLab, Neuronto, the MCP
            Research Alliance and HISTOR (alexar76). Cohere Labs&apos; ATE declares no license on its dataset card, and
            Glama-originated text is covered by Glama&apos;s own data license, so we publish neither beyond aggregate
            counts.
          </p>
        </Prose>
        <ol className="flex max-w-prose list-decimal flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          {d.sources.map((src) => (
            <li key={src.id} className="break-words">
              <a href={SOURCE_LINKS[src.id]} className={link} rel="noopener noreferrer">
                {src.name}
              </a>{" "}
              <span className="text-sm text-text-subtle">— {src.license}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
