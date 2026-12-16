import Link from "next/link";
import { ChartFrame } from "@/components/charts/chart-frame";
import { RankedBarChart } from "@/components/charts/ranked-bar-chart";
import { CodeBlock } from "@/components/code/code-block";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { pct1 } from "@/content/research/capability-intelligence-report";
import { costOf, strategy, times, toolExposureCost, usd } from "@/content/research/tool-exposure-cost-report";
import { e10, pct0, toolSelection } from "@/content/research/tool-selection-report";
import { formatDate, formatInt } from "@/lib/format";
import { site } from "@/lib/site";
import { H2, link, Prose } from "./registry-report-body";

export const TOOL_EXPOSURE_COST_REPORT_SECTIONS = [
  { id: "findings", label: "Key findings" },
  { id: "cost", label: "What showing tools costs" },
  { id: "shortlists", label: "Cheaper sets miss tools" },
  { id: "overlap", label: "Where tools overlap" },
  { id: "combinations", label: "Capabilities used together" },
  { id: "next", label: "What we measure next" },
  { id: "method", label: "Method and limits" },
  { id: "reproduce", label: "Data and reproduction" },
  { id: "references", label: "Sources" },
] as const;

const COMPANION = "/research/agent-capability-intelligence-supply-demand-discovery";
const PRICING = "https://platform.claude.com/docs/en/about-claude/pricing";
const MCP_ATLAS = "https://huggingface.co/datasets/ScaleAI/MCP-Atlas";

/** Short names for chart axes; the tables carry the full labels. */
const SHORT: Record<string, string> = {
  all_220: "All 220 tools",
  top_20: "Top 20",
  top_10: "Top 10",
  top_5: "Top 5",
  task_enabled: "Task's own tools",
};

/**
 * Horizontal bars for one magnitude (a single series: one colour, no legend).
 * Server-rendered HTML/CSS on a shared 0–max scale; each row prints its value,
 * and the frame's table view carries the same numbers.
 */
function MagnitudeBars({ rows }: { rows: { key: string; label: string; value: number; text: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2.5 pb-3" aria-hidden>
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,10rem)_1fr] sm:items-center sm:gap-3">
          <span className="truncate text-sm text-text-muted" title={r.label}>
            {r.label}
          </span>
          <span className="flex min-w-0 items-center gap-3">
            <span className="h-5 min-w-0 flex-1">
              <span
                className="block h-full rounded-r-[4px] bg-[var(--series-1)]"
                style={{ width: `${Math.max((r.value / max) * 100, 0.5)}%` }}
              />
            </span>
            <span className="w-28 shrink-0 text-right font-mono text-xs text-text tabular sm:w-32">{r.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ToolExposureCostReportBody() {
  const d = toolExposureCost;
  const { exposure: e, overlap: o } = d;
  const all = strategy("all_220");
  const enabled = strategy("task_enabled");
  const top10 = strategy("top_10");
  const top5 = strategy("top_5");
  const [haiku, , opus] = d.models;
  const tiers = e.definitionTiers;
  const firstPair = o.cooccurrence[0]!;
  const repoRoot = d.repository.split("/tree/")[0]!;
  const labPath = d.repository.split("/tree/main/")[1] ?? "research/agent-capability-lab";

  const findings = [
    {
      id: "multiple",
      figure: times(all.ratioToTaskEnabled),
      title: "Showing every tool costs about 16 times as much",
      body: `All ${formatInt(e.inventoryTools)} MCP-Atlas tools come to ${formatInt(e.inventoryTokens)} definition tokens per request. Definitions are re-sent with every request, so over a task's model turns (median ${e.turns.median}) that is a mean of ${formatInt(Math.round(all.perTaskMean))} tokens per task, against ${formatInt(Math.round(enabled.perTaskMean))} for the ${enabled.toolsShown} tools the task enables. At ${opus!.label} list prices that is ${usd(costOf(all, opus!.id))} against ${usd(costOf(enabled, opus!.id))} per 1,000 tasks, for the definitions alone.`,
    },
    {
      id: "repeats",
      figure: pct1(e.resentShare),
      title: "Most definition tokens are repeats",
      body: `Even with only the task's own tools, ${pct1(e.resentShare)} of the definition tokens a task uses re-send definitions the model already saw in an earlier turn. Prompt caching is built for exactly this. How much it recovers is one of the first things our measured runs will check.`,
    },
    {
      id: "shortlists",
      figure: pct1(top10.recall),
      title: "Cheaper shortlists leave out the tools tasks need",
      body: `Retrieving the top 10 of the 220 tools for each task costs about as much as the task's own tools (${times(top10.ratioToTaskEnabled)}). But it includes only ${pct1(top10.recall)} of the tools the reference solution used, and all of them in ${pct1(top10.complete)} of tasks. The top 5 is cheaper still (${times(top5.ratioToTaskEnabled)}) and includes ${pct1(top5.recall)}.`,
    },
    {
      id: "providers",
      figure: formatInt(o.minProviders),
      title: `Every capability these tasks need has at least ${formatInt(o.minProviders)} providers`,
      body: `Across the ${o.capabilitiesDemanded} capabilities the tasks need, the median is ${formatInt(Math.round(o.medianProviders))} providers. ${o.alternatives.cos08} of the ${o.alternatives.referenceTools} tools the benchmark's solutions call have a candidate alternative from another provider at embedding similarity 0.8 or higher (${o.alternatives.cos09} at 0.9). The hard part is choosing, not finding.`,
    },
    {
      id: "combinations",
      figure: formatInt(o.distinctCapabilityStacks),
      title: "Tasks combine capabilities in many ways",
      body: `The ${formatInt(o.tasks)} tasks use ${formatInt(o.distinctCapabilityStacks)} different combinations of capability areas. The most common pair, ${firstPair.aLabel.toLowerCase()} with ${firstPair.bLabel.toLowerCase()}, appears in ${firstPair.tasksBoth} tasks. Comparing tools one capability at a time misses how they're used together.`,
    },
  ];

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
          Every cost here is modelled: token counts of public tool definitions multiplied by list prices. No model, MCP
          server or tool was run. The measurements this model stands in for are described under{" "}
          <a href="#next" className={link}>
            what we measure next
          </a>
          .
        </p>
      </section>

      <section aria-labelledby="cost" className="flex flex-col gap-6">
        <H2 id="cost">What showing tools costs</H2>
        <Prose>
          <p>
            Before an agent can call a tool, the model has to read its definition: name, description and input schema.
            Those definitions go into every request. We took the {formatInt(e.tasks)} held-out tasks from Scale
            AI&apos;s{" "}
            <a href={MCP_ATLAS} className={link} rel="noopener noreferrer">
              MCP-Atlas
            </a>{" "}
            benchmark and modelled five ways of deciding which definitions a request carries. They range from all{" "}
            {formatInt(e.inventoryTools)} tools the benchmark uses to only the tools enabled for that task.
          </p>
          <p>
            For each task we counted the definition tokens per request and multiplied by the task&apos;s model turns:
            the tool-calling steps in its reference solution, plus one turn for the final answer. Tasks take a median of{" "}
            {e.turns.median} turns ({e.turns.min} to {e.turns.max}). Dollar figures apply{" "}
            <a href={PRICING} className={link} rel="noopener noreferrer">
              Anthropic&apos;s list input prices
            </a>{" "}
            as of {formatDate(`${d.pricesAsOf}T12:00:00Z`)}. They cover tool definitions only, not the task prompt, tool
            results, output or thinking, and assume no prompt caching.
          </p>
        </Prose>
        <ChartFrame
          title="Tool-definition tokens per task"
          subtitle={`Mean over ${formatInt(e.tasks)} held-out MCP-Atlas tasks; the multiple is against the task's own tools`}
          dataClass="controlled_experiment"
          footnote="Modelled from offline data with the o200k_base tokenizer; no model was called. Intervals are 95% bootstrap intervals over tasks."
          table={{
            columns: [
              { label: "What the model sees" },
              { label: "Tools shown", numeric: true },
              { label: "Tokens per request (median)", numeric: true },
              { label: "Tokens per task (mean)", numeric: true },
              { label: "95% CI", numeric: true },
              { label: "× task's own tools", numeric: true },
            ],
            rows: e.strategies.map((s) => [
              s.label,
              formatInt(s.toolsShown),
              formatInt(Math.round(s.perRequestMedian)),
              formatInt(Math.round(s.perTaskMean)),
              `${formatInt(Math.round(s.perTaskMeanLow))}–${formatInt(Math.round(s.perTaskMeanHigh))}`,
              times(s.ratioToTaskEnabled),
            ]),
          }}
        >
          <MagnitudeBars
            rows={e.strategies.map((s) => ({
              key: s.id,
              label: SHORT[s.id] ?? s.label,
              value: s.perTaskMean,
              text: `${formatInt(Math.round(s.perTaskMean))} · ${times(s.ratioToTaskEnabled)}`,
            }))}
          />
          <p className="sr-only">
            Tool-definition tokens per task:{" "}
            {e.strategies.map((s) => `${s.label} ${formatInt(Math.round(s.perTaskMean))}`).join(", ")}.
          </p>
        </ChartFrame>
        <Table caption="Modelled cost of tool definitions per 1,000 tasks, at list input prices">
          <THead>
            <TR>
              <TH scope="col">What the model sees</TH>
              {d.models.map((m) => (
                <TH key={m.id} scope="col" numeric>
                  {m.label}
                  <span className="block font-normal normal-case text-text-subtle">
                    ${m.inputUsdPerMTok.toFixed(2)} / M tokens
                  </span>
                </TH>
              ))}
            </TR>
          </THead>
          <TBody>
            {e.strategies.map((s) => (
              <TR key={s.id}>
                <TD className="min-w-48">{s.label}</TD>
                {d.models.map((m) => (
                  <TD key={m.id} numeric>
                    {usd(costOf(s, m.id))}
                  </TD>
                ))}
              </TR>
            ))}
          </TBody>
        </Table>
        <Prose>
          <p>
            Turns multiply the bill. With the task&apos;s own tools, {pct1(e.resentShare)} of a task&apos;s definition
            tokens are re-sends of definitions the model has already read. That is the case prompt caching is designed
            for: a cached prefix is billed at a fraction of the input price after the first request. We left caching out
            because its effect depends on request timing and on where the tools sit in the prompt. It&apos;s better
            measured than assumed.
          </p>
          <p>
            Small per-task amounts add up. On {haiku!.label} the gap between all tools and the task&apos;s own tools is{" "}
            {usd(costOf(all, haiku!.id) - costOf(enabled, haiku!.id))} per 1,000 tasks. On {opus!.label} it is{" "}
            {usd(costOf(all, opus!.id) - costOf(enabled, opus!.id))}, before the model has read the task.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="shortlists" className="flex flex-col gap-6">
        <H2 id="shortlists">Cheaper sets miss the tools tasks need</H2>
        <Prose>
          <p>
            The obvious fix is to show fewer tools: rank all {formatInt(e.inventoryTools)} against the task and send
            only the top few. The shortlists here use the {e.retrievalMethod.toLowerCase()} retriever. It was the best
            of ten methods at 5 and 10 tools in{" "}
            <Link href={COMPANION} className={link}>
              our retrieval benchmark
            </Link>
            , with its settings fixed on 100 separate development tasks. The question is how many of the tools each task
            needs make it into the set.
          </p>
        </Prose>
        <ChartFrame
          title="Tools the task needs that the model gets to see"
          subtitle={`Mean share of each task's reference tools included, ${formatInt(e.tasks)} held-out tasks, with 95% intervals`}
          dataClass="controlled_experiment"
          footnote="All 220 tools and the task's own tools include every reference tool by construction. Other tools may also solve a task, so recall is measured against one known solution."
          table={{
            columns: [
              { label: "What the model sees" },
              { label: "Reference tools included", numeric: true },
              { label: "95% CI", numeric: true },
              { label: "Tasks with all of them", numeric: true },
              { label: "× task's own tools (tokens)", numeric: true },
            ],
            rows: e.strategies.map((s) => [
              s.label,
              pct1(s.recall),
              `${pct1(s.recallLow)}–${pct1(s.recallHigh)}`,
              pct1(s.complete),
              times(s.ratioToTaskEnabled),
            ]),
          }}
        >
          <RankedBarChart
            valueLabel="Reference tools included"
            data={e.strategies.map((s) => ({
              key: s.id,
              label: SHORT[s.id] ?? s.label,
              value: s.recall,
              ci95: [s.recallLow, s.recallHigh],
              n: s.tasks,
            }))}
          />
        </ChartFrame>
        <Prose>
          <p>
            Every shortlist cheap enough to matter leaves out most of what the task needs. The top 10 includes{" "}
            {pct1(top10.recall)} of the reference tools and the complete set for {pct1(top10.complete)} of tasks. Of
            these five, the task&apos;s own tools are the only set that is both small and complete, and the
            benchmark&apos;s authors chose them knowing the task. In real use someone has to make that choice: a person,
            a recommendation, or the model asking for more tools partway through. Our planned runs test the last of
            these.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="overlap" className="flex flex-col gap-6">
        <H2 id="overlap">Where tools overlap</H2>
        <Prose>
          <p>
            Overlap is why the choice is hard. We counted providers in the public MCP catalog data behind{" "}
            <Link href={COMPANION} className={link}>
              our companion report
            </Link>{" "}
            for each capability MCP-Atlas tasks need. A provider counts when at least one of its tools is classified to
            the capability. Every one of the {o.capabilitiesDemanded} capabilities has at least{" "}
            {formatInt(o.minProviders)} providers, and the median is {formatInt(Math.round(o.medianProviders))}.
          </p>
          <p>
            Some overlap is literal. {pct1(o.identityShareInSharedDefinitions)} of {formatInt(o.identities)} tool
            identities share their exact definition with another, and {formatInt(o.definitionsSharedAcrossProviders)}{" "}
            definitions appear under two or more providers. For the {o.alternatives.referenceTools} tools the
            benchmark&apos;s reference solutions call, we looked for a tool from another provider with the same
            capability and a similar definition. {o.alternatives.cos08} have at least one at embedding similarity 0.8 or
            higher, and {o.alternatives.cos09} at 0.9.
          </p>
        </Prose>
        <Table caption="The ten capabilities MCP-Atlas tasks need most, and how many providers offer each">
          <THead>
            <TR>
              <TH scope="col">Capability</TH>
              <TH scope="col" numeric>
                Tasks needing it
              </TH>
              <TH scope="col" numeric>
                Providers
              </TH>
              <TH scope="col" numeric>
                Benchmark tools with a candidate alternative
              </TH>
            </TR>
          </THead>
          <TBody>
            {o.capabilities.map((c) => (
              <TR key={c.id}>
                <TD className="min-w-48">
                  {c.label}
                  <span className="mt-1 block text-xs text-text-subtle">{c.parentLabel}</span>
                </TD>
                <TD numeric>
                  {formatInt(c.tasks)} <span className="text-text-subtle">({pct1(c.tasks / o.tasks)})</span>
                </TD>
                <TD numeric>{formatInt(c.providers)}</TD>
                <TD numeric>{c.toolsChecked === 0 ? "—" : `${c.withAlternative} of ${c.toolsChecked}`}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <p className="max-w-prose text-sm leading-relaxed text-text-subtle">
          Tasks are counted out of all {formatInt(o.tasks)} MCP-Atlas tasks. Capabilities come from a rule-based
          taxonomy, so provider counts inherit its errors. A candidate alternative is a similar definition from another
          provider, not a tested substitute. The companion report&apos;s median of 926 providers also counts the
          &ldquo;unclassified&rdquo; bucket; this note leaves it out.
        </p>
      </section>

      <section aria-labelledby="combinations" className="flex flex-col gap-6">
        <H2 id="combinations">Capabilities used together</H2>
        <Prose>
          <p>
            Agents rarely use one capability at a time. The {formatInt(o.tasks)} reference solutions combine capability
            areas in {formatInt(o.distinctCapabilityStacks)} different ways. These are the pairs that appear together
            most often. Lift above 1 means the pair occurs more often than it would if the two were unrelated.
          </p>
        </Prose>
        <Table caption="Capability areas most often used together in MCP-Atlas reference solutions">
          <THead>
            <TR>
              <TH scope="col">Capability areas</TH>
              <TH scope="col" numeric>
                Tasks using both
              </TH>
              <TH scope="col" numeric>
                Lift
              </TH>
            </TR>
          </THead>
          <TBody>
            {o.cooccurrence.map((c) => (
              <TR key={`${c.a}+${c.b}`}>
                <TD className="min-w-56">
                  {c.aLabel} + {c.bLabel}
                </TD>
                <TD numeric>{formatInt(c.tasksBoth)}</TD>
                <TD numeric>{c.lift.toFixed(2)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Prose>
          <p>
            Pairs that often appear together are where whole stacks are worth comparing, not single tools: how well one
            tool&apos;s output feeds the next only shows when they run together. These pairs describe one
            benchmark&apos;s reference solutions, not usage in production.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="next" className="flex flex-col gap-6">
        <H2 id="next">What we measure next</H2>
        <Prose>
          <p>
            This note is a model. The first measured run has since tested part of it.{" "}
            <Link href="/research/how-an-ai-agent-chooses-between-look-alike-tools" className={link}>
              How an AI agent chooses between look-alike tools
            </Link>{" "}
            reports {formatInt(toolSelection.run.requests)} first tool calls from {toolSelection.run.modelLabel} on{" "}
            {formatInt(toolSelection.design.tasks)} of the held-out tasks used here, priced from the token usage each
            response reported:
          </p>
        </Prose>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li>
            {toolSelection.run.modelLabel}&apos;s tokenizer counted {toolSelection.run.tokenizerRatio.toFixed(2)}× our
            stand-in&apos;s tokens. The all-tools request averaged{" "}
            {formatInt(Math.round(e10("full_inventory").promptTokensMean))} prompt tokens, task included, against the{" "}
            {formatInt(e.inventoryTokens)} definition tokens modelled here.
          </li>
          <li>
            Prompt caching served {pct0(e10("full_inventory").cachedShare)} of those tokens, so each all-tools request
            cost {(e10("full_inventory").usdPerRequest / e10("full_enabled").usdPerRequest).toFixed(1)}× a request with
            the task&apos;s own tools.
          </li>
          <li>
            All {formatInt(e.inventoryTools)} tools matched the expected first tool in{" "}
            {pct0(e10("full_inventory").correct.value)} of tasks, against {pct0(e10("full_enabled").correct.value)} for
            the task&apos;s own tools. Top-5 and top-10 shortlists matched far fewer, mostly because they left the
            expected tool out.
          </li>
        </ul>
        <Prose>
          <p>
            Still to measure: the cost of a successful task end to end, with live MCP tools, not only the cost of
            choosing the first one.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="method" className="flex flex-col gap-6">
        <H2 id="method">Method and limits</H2>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li>
            Token counts use the o200k_base tokenizer as a stand-in. Claude&apos;s tokenizers count the same text
            differently, so dollar figures are estimates.
          </li>
          <li>
            Of the {formatInt(e.inventoryTools)} benchmark tools, {tiers.exact} have their exact published definition,{" "}
            {tiers.nearest} the nearest published version and {tiers.lineage} a candidate from the same tool lineage.{" "}
            {tiers.nameOnly} have no recovered definition and are counted by name alone, so the totals are likely low.
          </li>
          <li>
            Turns come from one reference solution per task. Real agents may take more turns or fewer, and every
            per-task figure scales with them.
          </li>
          <li>
            Only tool definitions are counted. The task and system prompts, tool results, output and thinking often cost
            more in practice. Prompt caching, which can cut the cost of repeated definitions sharply, is excluded.
          </li>
          <li>
            Prices are list input prices as of {formatDate(`${d.pricesAsOf}T12:00:00Z`)}. {haiku!.label}&apos;s price
            applies to prompts of up to 100,000 tokens and is higher above that. The all-tools request is{" "}
            {formatInt(e.inventoryTokens)} tokens by our count, so a longer prompt or a tokenizer that counts more could
            push it over. In the measured run, every all-tools request was over.
          </li>
          <li>
            &ldquo;Reference tools included&rdquo; is measured against one known solution. A shortlist may hold other
            tools that also work.
          </li>
          <li>
            Overlap figures come from automated classification and similarity. They show where alternatives may exist,
            not that they work as substitutes.
          </li>
          <li>
            MCP-Atlas is one benchmark, built to exercise many servers. No JaguarAI or {site.name} production data was
            used.
          </li>
        </ul>
      </section>

      <section aria-labelledby="reproduce" className="flex flex-col gap-6">
        <H2 id="reproduce">Data and reproduction</H2>
        <Prose>
          <p>
            The aggregate tables behind this page are published as{" "}
            <a href={`/research/${d.id}.csv`} className={link} download>
              CSV
            </a>{" "}
            and{" "}
            <a href={`/research/${d.id}.json`} className={link} download>
              JSON
            </a>
            . The{" "}
            <a href={d.repository} className={link} rel="noopener noreferrer">
              code and tests
            </a>{" "}
            are on GitHub. This analysis is experiment E12 in the same lab as{" "}
            <Link href={COMPANION} className={link}>
              our companion report
            </Link>
            , and reads its committed results. No new data is collected.
          </p>
        </Prose>
        <CodeBlock
          language="bash"
          code={[
            `git clone ${repoRoot}.git`,
            `cd ${repoRoot.split("/").pop()}/${labPath}`,
            "uv venv && uv pip sync requirements.lock",
            "python run.py collect && python run.py normalize && python run.py embed",
            "python run.py experiments          # E01-E12; E12 alone: --only e12",
            "python run.py web-export --out reports/web",
          ].join("\n")}
        />
        <Prose>
          <p>
            These results were generated from commit{" "}
            <code className="font-mono text-xs break-all text-text">{d.codeCommit.slice(0, 12)}</code>.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="references" className="flex flex-col gap-6">
        <H2 id="references">Sources</H2>
        <ol className="flex max-w-prose list-decimal flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li className="break-words">
            <a href={MCP_ATLAS} className={link} rel="noopener noreferrer">
              Scale AI, MCP-Atlas
            </a>{" "}
            <span className="text-sm text-text-subtle">— tasks, enabled tools and reference solutions, CC BY 4.0</span>
          </li>
          <li className="break-words">
            <Link href={COMPANION} className={link}>
              What AI agents need, what exists, and how they find it
            </Link>{" "}
            <span className="text-sm text-text-subtle">
              — tool supply, retrieval benchmark and dataset attributions
            </span>
          </li>
          <li className="break-words">
            <a href={PRICING} className={link} rel="noopener noreferrer">
              Anthropic, Claude API pricing
            </a>{" "}
            <span className="text-sm text-text-subtle">— list input prices used for the dollar figures</span>
          </li>
        </ol>
      </section>
    </div>
  );
}
