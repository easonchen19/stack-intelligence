import Link from "next/link";
import { ChartFrame } from "@/components/charts/chart-frame";
import { RankedBarChart } from "@/components/charts/ranked-bar-chart";
import { CodeBlock } from "@/components/code/code-block";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { toolExposureCost } from "@/content/research/tool-exposure-cost-report";
import {
  e08,
  e10,
  pct0,
  points,
  pointsRange,
  pValue,
  selectionTest,
  toolSelection,
  usd4,
  type SelectionCondition,
  type SelectionTest,
} from "@/content/research/tool-selection-report";
import { formatDate, formatInt } from "@/lib/format";
import { site } from "@/lib/site";
import { H2, link, Prose } from "./registry-report-body";

export const TOOL_SELECTION_REPORT_SECTIONS = [
  { id: "findings", label: "Key findings" },
  { id: "setup", label: "What we measured" },
  { id: "lookalike", label: "Look-alike tools" },
  { id: "exposure", label: "Which tools to show" },
  { id: "definitions", label: "Definitions and wording" },
  { id: "cost", label: "Measured tokens and cost" },
  { id: "next", label: "What we test next" },
  { id: "method", label: "Method and limits" },
  { id: "reproduce", label: "Data and reproduction" },
  { id: "references", label: "Sources" },
] as const;

const COST_NOTE = "/research/what-it-costs-to-show-an-agent-its-tools";
const COMPANION = "/research/agent-capability-intelligence-supply-demand-discovery";
const MCP_ATLAS = "https://huggingface.co/datasets/ScaleAI/MCP-Atlas";
const PRICING = "https://platform.claude.com/docs/en/about-claude/pricing";

const NS = [5, 10, 20, 50] as const;
const SHORTLISTS = ["capability_k10", "capability_k5", "bm25_k10", "bm25_k5", "dynamic_k5"] as const;
const E10_ORDER = ["full_enabled", "compressed_full", "full_inventory", ...SHORTLISTS] as const;
/** Short names for the chart axis; the tables carry the full labels. */
const E10_SHORT: Record<string, string> = {
  full_enabled: "Task's own tools",
  compressed_full: "Own tools, trimmed",
  full_inventory: "All 220 tools",
  capability_k10: "Capability top 10",
  capability_k5: "Capability top 5",
  bm25_k10: "Keyword top 10",
  bm25_k5: "Keyword top 5",
  dynamic_k5: "Top 5 + ask more",
};

/** Lowest and highest of a set of shares, as whole percentages ("16–20%"). */
const span = (vals: number[]) => {
  const lo = pct0(Math.min(...vals));
  const hi = pct0(Math.max(...vals));
  return lo === hi ? lo : `${lo.slice(0, -1)}–${hi}`;
};

/** What a paired comparison compares, in words. */
function testLabel(t: SelectionTest) {
  const m = /^E08_N(\d+)_similar_vs_unrelated$/.exec(t.id);
  if (m) return `${m[1]} tools: look-alike vs unrelated`;
  if (t.id === "E08_unrelated_N50_vs_N5") return "Unrelated tools: 50 vs 5";
  if (t.id === "E08_similar_N50_vs_N5") return "Look-alike tools: 50 vs 5";
  const c = toolSelection.e10.conditions.find((x) => x.id === t.a);
  return c ? `${c.label} vs the task's own tools` : t.id;
}

/**
 * Two series per row (unrelated vs look-alike tools) on one 0–100% scale: a
 * dumbbell per list size. Server-rendered HTML; slot 1 (circle) and slot 2
 * (square) differ in shape as well as colour, every mark prints its value, and
 * the frame's table view carries the same numbers.
 */
function LookalikeDumbbell() {
  const rows = NS.map((n) => ({ n, u: e08(n, "unrelated"), s: e08(n, "similar") }));
  const x = (v: number) => `${v * 100}%`;
  const tip = (c: SelectionCondition, kind: string, n: number) =>
    `${kind}, ${n} tools: ${pct0(c.correct.value)} (${c.correctWhenShown} of ${c.tasks} tasks)`;
  return (
    <div className="pb-3">
      <div className="grid grid-cols-[4.5rem_1fr] gap-x-3" aria-hidden>
        <span />
        <div className="relative mx-10 h-5">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2 font-mono text-[11px] text-text-muted tabular"
              style={{ left: x(t) }}
            >
              {Math.round(t * 100)}%
            </span>
          ))}
        </div>
        {rows.map(({ n, u, s }) => (
          <div key={n} className="contents">
            <span className="self-center py-3 text-sm text-text-muted">{n} tools</span>
            <div className="relative mx-10 h-11">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <span key={t} className="absolute inset-y-0 w-px bg-[var(--chart-grid)]" style={{ left: x(t) }} />
              ))}
              <span
                className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-[var(--border-strong)]"
                style={{ left: x(s.correct.value), width: x(u.correct.value - s.correct.value) }}
              />
              <span
                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-[2px] bg-[var(--series-2)] ring-2 ring-[var(--surface)]"
                style={{ left: x(s.correct.value) }}
                title={tip(s, "Look-alike tools", n)}
              />
              <span
                className="absolute top-1/2 -translate-x-full -translate-y-1/2 pr-3 font-mono text-xs text-text tabular"
                style={{ left: x(s.correct.value) }}
              >
                {pct0(s.correct.value)}
              </span>
              <span
                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--series-1)] ring-2 ring-[var(--surface)]"
                style={{ left: x(u.correct.value) }}
                title={tip(u, "Unrelated tools", n)}
              />
              <span
                className="absolute top-1/2 -translate-y-1/2 pl-3 font-mono text-xs text-text tabular"
                style={{ left: x(u.correct.value) }}
              >
                {pct0(u.correct.value)}
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="sr-only">
        Share of tasks where the first call was the expected tool:{" "}
        {rows
          .map(
            ({ n, u, s }) =>
              `${n} tools, ${pct0(u.correct.value)} with unrelated tools and ${pct0(s.correct.value)} with look-alike tools`,
          )
          .join("; ")}
        .
      </p>
    </div>
  );
}

function DumbbellLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-muted">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rounded-full bg-[var(--series-1)]" />
        Unrelated tools
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rounded-[2px] bg-[var(--series-2)]" />
        Look-alike tools
      </li>
    </ul>
  );
}

/** "Example call added", not "Example call: example call added". */
const effectName = (e: { label: string; changed: string }) =>
  e.changed.toLowerCase().includes(e.label.toLowerCase())
    ? e.changed.charAt(0).toUpperCase() + e.changed.slice(1)
    : `${e.label}: ${e.changed}`;

const ci = (r: { low: number; high: number }) => `${pct0(r.low)}–${pct0(r.high)}`;

export function ToolSelectionReportBody() {
  const d = toolSelection;
  const run = d.run;
  const u5 = e08(5, "unrelated");
  const s5 = e08(5, "similar");
  const u50 = e08(50, "unrelated");
  const s50 = e08(50, "similar");
  const gaps = NS.map((n) => selectionTest(`E08_N${n}_similar_vs_unrelated`));
  const gapLo = Math.min(...gaps.map((t) => -t.diff));
  const gapHi = Math.max(...gaps.map((t) => -t.diff));
  const own = e10("full_enabled");
  const trimmed = e10("compressed_full");
  const all = e10("full_inventory");
  const dyn = e10("dynamic_k5");
  const shortlists = SHORTLISTS.map((id) => e10(id));
  const searchOnly = shortlists.filter((c) => c.id !== "dynamic_k5");
  const allVsOwn = selectionTest("E10_full_inventory_vs_full_enabled");
  const trimmedVsOwn = selectionTest("E10_compressed_full_vs_full_enabled");
  const e10Tests = d.tests.filter((t) => t.experiment === "e10").length;
  const e08Tests = d.tests.filter((t) => t.experiment === "e08").length;
  const tokenSaving = 1 - trimmed.promptTokensMean / own.promptTokensMean;
  const allTokens = all.promptTokensMean / own.promptTokensMean;
  const allCost = all.usdPerRequest / own.usdPerRequest;
  const nameEffect = d.e09.effects.find((e) => e.factor === "name")!;
  const long = run.longPrompt!;
  const modelled = toolExposureCost.exposure.inventoryTokens;
  const repoRoot = d.repository.split("/tree/")[0]!;
  const labPath = d.repository.split("/tree/main/")[1] ?? "research/agent-capability-lab";
  const e10Rows = E10_ORDER.map((id) => e10(id));

  const findings = [
    {
      id: "lookalike",
      figure: `${pct0(u5.correct.value)} → ${pct0(s5.correct.value)}`,
      title: `Look-alike tools cost ${Math.round(gapLo * 100)} to ${Math.round(gapHi * 100)} points`,
      body: `With 5 tools shown, ${run.modelLabel} picked the expected tool first in ${pct0(u5.correct.value)} of tasks when the other four were unrelated, and in ${pct0(s5.correct.value)} when they were the most similar tools available. The gap held at 10, 20 and 50 tools, and every one of those differences is significant after correction. Most misses still chose a tool for the same capability (${pct0(s5.sameCapability.value)} at 5 tools), so the model was choosing among near-equivalents. Whether those would have worked was not tested.`,
    },
    {
      id: "length",
      figure: `${pct0(u5.correct.value)} → ${pct0(u50.correct.value)}`,
      title: "Longer lists cost less than look-alike ones",
      body: `Going from 5 to 50 unrelated tools lowered the rate from ${pct0(u5.correct.value)} to ${pct0(u50.correct.value)} (${points(u50.correct.value - u5.correct.value)}), while the prompt grew from ${formatInt(Math.round(u5.promptTokensMean))} to ${formatInt(Math.round(u50.promptTokensMean))} tokens. With look-alike tools it fell from ${pct0(s5.correct.value)} to ${pct0(s50.correct.value)} (${points(s50.correct.value - s5.correct.value)}). Both drops are significant.`,
    },
    {
      id: "shortlists",
      figure: span(shortlists.map((c) => c.targetShown)),
      title: "Search shortlists usually left the expected tool out",
      body: `Top-5 and top-10 shortlists from keyword or capability-aware search matched the expected tool in ${span(searchOnly.map((c) => c.correct.value))} of tasks, against ${pct0(own.correct.value)} for the task's own tools. The expected tool made the shortlist in only ${span(shortlists.map((c) => c.targetShown))} of tasks. When it did, the model picked it ${span(shortlists.map((c) => c.correctWhenShown / c.targetShownTasks))} of the time, on 10 to 15 tasks each. Given a way to ask for 5 more tools, the model asked in ${pct0(dyn.expanded)} of tasks and matched ${pct0(dyn.correct.value)}.`,
    },
    {
      id: "all",
      figure: `${pct0(all.correct.value)}`,
      title: "All 220 tools: lower, but not conclusively",
      body: `Showing every tool matched the expected tool in ${pct0(all.correct.value)} of tasks, against ${pct0(own.correct.value)} for the task's own tools (${points(allVsOwn.diff)}, 95% interval ${pointsRange(allVsOwn.low, allVsOwn.high)}). After correcting for the ${e10Tests} comparisons in this experiment the difference is not significant (adjusted p = ${pValue(allVsOwn.pHolm)}). Each request carried ${allTokens.toFixed(0)}× the prompt tokens, but prompt caching held the cost to ${allCost.toFixed(1)}× per request.`,
    },
    {
      id: "trim",
      figure: `−${Math.round(tokenSaving * 100)}%`,
      title: "Trimming definitions saved tokens at no measurable cost",
      body: `The task's own tools with shortened definitions used ${Math.round(tokenSaving * 100)}% fewer prompt tokens and matched the expected tool in ${pct0(trimmed.correct.value)} of tasks, against ${pct0(own.correct.value)} (not significant). None of four wording changes to the expected tool's definition had a significant effect either. The largest, a meaningless name, was ${points(nameEffect.diff)} (95% interval ${pointsRange(nameEffect.low, nameEffect.high)}).`,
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
          &ldquo;Expected tool&rdquo; is the first tool in the benchmark&apos;s reference solution. Other tools may also
          start a task well, so these rates are agreement with one known solution, not success. One model, one response
          per task and condition, {d.design.tasks} tasks. No tool was run.
        </p>
      </section>

      <section aria-labelledby="setup" className="flex flex-col gap-6">
        <H2 id="setup">What we measured</H2>
        <Prose>
          <p>
            Before an agent calls a tool it has to choose one. We measured that choice. Each request gave{" "}
            {run.modelLabel} a task and a list of tool definitions, and asked for the first tool call needed to start.
            We recorded which tool it called and the arguments it passed, plus the token usage the API reported.
          </p>
          <p>
            The tasks are {d.design.tasks} held-out tasks from Scale AI&apos;s{" "}
            <a href={MCP_ATLAS} className={link} rel="noopener noreferrer">
              MCP-Atlas
            </a>{" "}
            benchmark. None were used to tune anything, and every one has a reference solution. Each task ran under 24
            conditions in three experiments, {formatInt(run.requests)} requests in all:
          </p>
        </Prose>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li>
            <strong className="font-semibold text-text">Look-alike tools.</strong> The expected tool plus 4, 9, 19 or 49
            others: either the most similar tools we have definitions for, or unrelated tools of similar length.
          </li>
          <li>
            <strong className="font-semibold text-text">Definitions and wording.</strong> The expected tool among its 9
            closest look-alikes, with its name, description, parameter descriptions and an example call changed in a
            fractional factorial design.
          </li>
          <li>
            <strong className="font-semibold text-text">Which tools to show.</strong> Eight ways of choosing the list,
            from the tools the benchmark enables for the task to all 220 tools it uses, plus search-based shortlists.
          </li>
        </ul>
        <Prose>
          <p>
            The run used {run.modelLabel} at low effort, with the provider&apos;s default sampling. It ran on{" "}
            {formatDate(run.startedAt)} and took{" "}
            {Math.round((Date.parse(run.completedAt) - Date.parse(run.startedAt)) / 60000)} minutes. All{" "}
            {formatInt(run.successful)} requests returned a response, with no errors or retries. In{" "}
            {formatInt(run.stopReasons.end_turn ?? 0)} of them the model answered without calling a tool.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="lookalike" className="flex flex-col gap-6">
        <H2 id="lookalike">Look-alike tools</H2>
        <Prose>
          <p>
            Agents increasingly see tools that overlap: several search tools, several file readers, the same API wrapped
            by different providers. We picked the look-alikes by embedding similarity to the expected tool, and the
            unrelated tools from different capabilities with a similar definition length, so both lists cost about the
            same to read.
          </p>
        </Prose>
        <ChartFrame
          title="First call matches the expected tool"
          subtitle={`Share of ${d.design.tasks} held-out tasks, by list size and kind of other tools`}
          dataClass="controlled_experiment"
          legend={<DumbbellLegend />}
          footnote={`Measured on ${run.modelLabel}, one response per task and condition. Each rate's 95% interval spans roughly ±10 to ±14 points; see the data table.`}
          table={{
            columns: [
              { label: "Tools shown" },
              { label: "Unrelated tools", numeric: true },
              { label: "95% CI", numeric: true },
              { label: "Look-alike tools", numeric: true },
              { label: "95% CI", numeric: true },
              { label: "Look-alike: same capability", numeric: true },
              { label: "Difference (points)", numeric: true },
            ],
            rows: NS.map((n) => {
              const u = e08(n, "unrelated");
              const s = e08(n, "similar");
              const t = selectionTest(`E08_N${n}_similar_vs_unrelated`);
              return [
                n,
                pct0(u.correct.value),
                ci(u.correct),
                pct0(s.correct.value),
                ci(s.correct),
                pct0(s.sameCapability.value),
                `${points(t.diff)} (${pointsRange(t.low, t.high)})`,
              ];
            }),
          }}
        >
          <LookalikeDumbbell />
        </ChartFrame>
        <Prose>
          <p>
            Look-alikes did more damage than length. At every list size, swapping unrelated tools for look-alikes cost{" "}
            {Math.round(gapLo * 100)} to {Math.round(gapHi * 100)} points. Growing the list tenfold cost{" "}
            {Math.round((u5.correct.value - u50.correct.value) * 100)} points with unrelated tools and{" "}
            {Math.round((s5.correct.value - s50.correct.value) * 100)} with look-alikes.
          </p>
          <p>
            A miss here isn&apos;t necessarily a mistake. With 5 tools, {pct0(s5.sameCapability.value)} of look-alike
            picks had the expected tool&apos;s capability, against {pct0(s5.correct.value)} that matched it exactly.
            Some look-alikes may do the job just as well. What the numbers do show is that when tools overlap, which one
            gets called becomes much less predictable. That matters for anyone who wants their tool chosen, and for
            anyone who has to debug why it wasn&apos;t.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="exposure" className="flex flex-col gap-6">
        <H2 id="exposure">Which tools to show</H2>
        <Prose>
          <p>
            Our{" "}
            <Link href={COST_NOTE} className={link}>
              cost note
            </Link>{" "}
            modelled what each way of choosing the tool list costs, and how often it leaves out the tools a task needs.
            Here we measured what the model does with each list. The shortlists use the keyword (BM25) and
            capability-aware retrievers from{" "}
            <Link href={COMPANION} className={link}>
              our retrieval benchmark
            </Link>
            , with settings fixed on separate development tasks. The &ldquo;ask for more&rdquo; list starts with the
            capability-aware top 5 and adds a tool that returns 5 more search results once.
          </p>
        </Prose>
        <ChartFrame
          title="First call matches the expected tool, by tool list"
          subtitle={`Share of ${d.design.tasks} held-out tasks, with 95% intervals`}
          dataClass="controlled_experiment"
          footnote="Shortlists can only match when they include the expected tool; the table shows how often they did."
          table={{
            columns: [
              { label: "What the model sees" },
              { label: "Tools shown (mean)", numeric: true },
              { label: "Correct first call", numeric: true },
              { label: "95% CI", numeric: true },
              { label: "Expected tool in the list", numeric: true },
              { label: "Correct when in the list", numeric: true },
            ],
            rows: e10Rows.map((c) => [
              c.label,
              c.toolsShownMean.toFixed(1),
              pct0(c.correct.value),
              ci(c.correct),
              pct0(c.targetShown),
              `${c.correctWhenShown} of ${c.targetShownTasks}`,
            ]),
          }}
        >
          <RankedBarChart
            valueLabel="First call matches the expected tool"
            data={e10Rows.map((c) => ({
              key: c.id,
              label: E10_SHORT[c.id] ?? c.label,
              value: c.correct.value,
              ci95: [c.correct.low, c.correct.high],
              n: c.tasks,
            }))}
          />
        </ChartFrame>
        <Table caption="Tool lists compared: matches, prompt size and cost per request">
          <THead>
            <TR>
              <TH scope="col">What the model sees</TH>
              <TH scope="col" numeric>
                Correct
              </TH>
              <TH scope="col" numeric>
                Any solution tool
              </TH>
              <TH scope="col" numeric>
                No call
              </TH>
              <TH scope="col" numeric>
                Prompt tokens
              </TH>
              <TH scope="col" numeric>
                $ per request
              </TH>
            </TR>
          </THead>
          <TBody>
            {e10Rows.map((c) => (
              <TR key={c.id}>
                <TD className="min-w-48">{c.label}</TD>
                <TD numeric>{pct0(c.correct.value)}</TD>
                <TD numeric>{pct0(c.anyReference.value)}</TD>
                <TD numeric>{pct0(c.noToolCall)}</TD>
                <TD numeric>{formatInt(Math.round(c.promptTokensMean))}</TD>
                <TD numeric>{usd4(c.usdPerRequest)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Prose>
          <p>
            Shortlists failed at retrieval, not at choosing. The expected tool reached the list in only{" "}
            {span(shortlists.map((c) => c.targetShown))} of tasks. When it did, the model usually picked it, though on
            too few tasks to compare with the task&apos;s own tools. The &ldquo;ask for more&rdquo; option was used in{" "}
            {pct0(dyn.expanded)} of tasks, and the model called no tool at all in {pct0(dyn.noToolCall)}, more than with
            any other list.
          </p>
          <p>
            The task&apos;s own tools did best, but someone chose them knowing the task. They matched the expected tool
            in {pct0(own.correct.value)} of tasks, and in {pct0(own.anyReference.value)} the model picked a tool the
            reference solution uses at some point. Showing all 220 tools cost {points(allVsOwn.diff).replace("−", "")}{" "}
            in our sample, but with an interval from {pointsRange(allVsOwn.low, allVsOwn.high)} points and an adjusted p
            of {pValue(allVsOwn.pHolm)}, more tasks are needed to say how much.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="definitions" className="flex flex-col gap-6">
        <H2 id="definitions">Definitions and wording</H2>
        <Prose>
          <p>
            Does how a tool is described change whether it gets picked? We changed four things about the expected
            tool&apos;s definition while it sat among its 9 closest look-alikes. A 2<sup>4−1</sup> fractional factorial
            design covers the four changes in 8 conditions; each effect below is the average difference between the
            conditions with and without that change.
          </p>
        </Prose>
        <Table caption="Effect of changing the expected tool's definition on matching it (2⁴⁻¹ fractional factorial)">
          <THead>
            <TR>
              <TH scope="col">Change</TH>
              <TH scope="col" numeric>
                With the change
              </TH>
              <TH scope="col" numeric>
                Without
              </TH>
              <TH scope="col" numeric>
                Effect (95% CI)
              </TH>
              <TH scope="col" numeric>
                p
              </TH>
            </TR>
          </THead>
          <TBody>
            {d.e09.effects.map((e) => (
              <TR key={e.factor}>
                <TD className="min-w-48">
                  {effectName(e)}
                  <span className="mt-1 block text-xs text-text-subtle">instead of: {e.baseline}</span>
                </TD>
                <TD numeric>{(e.meanChanged * 100).toFixed(1)}%</TD>
                <TD numeric>{(e.meanBaseline * 100).toFixed(1)}%</TD>
                <TD numeric>
                  {points(e.diff)} ({pointsRange(e.low, e.high)})
                </TD>
                <TD numeric>{pValue(e.p)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Prose>
          <p>
            None of the four effects is distinguishable from zero. Every interval includes it. Replacing the name with a
            meaningless one came closest ({points(nameEffect.diff)}, {pointsRange(nameEffect.low, nameEffect.high)}). In
            this design each effect is confounded with a three-way interaction of the other changes, so a real effect
            could be masked or mimicked. With {d.design.tasks} tasks, effects smaller than about 5 points can&apos;t be
            detected.
          </p>
          <p>
            Trimming every definition in the task&apos;s own tools pointed the same way. Shortened descriptions and
            schemas used {Math.round(tokenSaving * 100)}% fewer prompt tokens and matched the expected tool in{" "}
            {pct0(trimmed.correct.value)} of tasks, against {pct0(own.correct.value)} ({points(trimmedVsOwn.diff)},
            adjusted p = {pValue(trimmedVsOwn.pHolm)}). Shorter definitions didn&apos;t measurably hurt the choice. We
            didn&apos;t test whether they hurt the arguments the model passes later in a task.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="cost" className="flex flex-col gap-6">
        <H2 id="cost">Measured tokens and cost</H2>
        <Prose>
          <p>
            The run read {formatInt(run.promptTokens)} prompt tokens and wrote {formatInt(run.outputTokens)} output
            tokens. At{" "}
            <a href={PRICING} className={link} rel="noopener noreferrer">
              list prices
            </a>{" "}
            as of {formatDate(`${run.pricesAsOf}T12:00:00Z`)}, that comes to ${run.spentUsd.toFixed(2)}, computed from
            the usage each response reported. Three measurements correct our modelled estimates:
          </p>
        </Prose>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li>
            <strong className="font-semibold text-text">Claude counts more tokens than our stand-in.</strong>{" "}
            {run.modelLabel}&apos;s tokenizer counted {run.tokenizerRatio.toFixed(2)}× the o200k_base estimate we used
            for planning. The all-tools request averaged {formatInt(Math.round(all.promptTokensMean))} prompt tokens;
            the{" "}
            <Link href={COST_NOTE} className={link}>
              cost note
            </Link>{" "}
            modelled {formatInt(modelled)} definition tokens for the same 220 tools.
          </li>
          <li>
            <strong className="font-semibold text-text">That crossed a price line.</strong> Above{" "}
            {formatInt(long.aboveTokens)} prompt tokens, {run.modelLabel} is billed at $
            {long.inputUsdPerMTok.toFixed(2)} rather than ${run.inputUsdPerMTok.toFixed(2)} per million input tokens.
            Every all-tools request was above it (up to {formatInt(all.promptTokensMax)}). Those 50 requests alone added
            ${(run.spentUsd - run.spentUsdStandardRateOnly).toFixed(2)} to the run.
          </li>
          <li>
            <strong className="font-semibold text-text">Caching recovers most of the repeat cost.</strong> The 220
            definitions were the same for every task, so {pct0(all.cachedShare)} of the all-tools prompt tokens were
            read from the prompt cache. Each request cost {usd4(all.usdPerRequest)}, against {usd4(own.usdPerRequest)}{" "}
            for the task&apos;s own tools: {allCost.toFixed(1)}× the cost for {allTokens.toFixed(0)}× the tokens.
          </li>
        </ul>
        <Prose>
          <p>
            Cache prices are list multiples of the input price (reads {run.cacheReadMultiplier}×, writes{" "}
            {run.cacheWriteMultiplier}×). The provider&apos;s invoice is the authoritative figure.
          </p>
        </Prose>
      </section>

      <section aria-labelledby="next" className="flex flex-col gap-6">
        <H2 id="next">What we test next</H2>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li>
            Whether the look-alike tools the model picked would have worked: run the first calls against live tools and
            score the whole task, not the first choice.
          </li>
          <li>Other models and higher effort, and more tasks, to narrow intervals that are ±10 to ±14 points now.</li>
          <li>Several responses per task, to separate consistent preferences from sampling noise.</li>
          <li>
            Shortlists built for recall, since the shortlists here failed at retrieval: for example, choosing
            capabilities first and tools second.
          </li>
        </ul>
      </section>

      <section aria-labelledby="method" className="flex flex-col gap-6">
        <H2 id="method">Method and limits</H2>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 leading-relaxed text-text-muted">
          <li>
            One model ({run.modelLabel}, low effort, default sampling) and one response per task and condition. Other
            models, settings and prompts may behave differently.
          </li>
          <li>
            Correct means the first tool call names the first tool in the task&apos;s reference solution. We also report
            any tool the solution uses, and a tool with the same capability label, as more lenient measures. No tool was
            executed, and nothing here measures whether a task succeeds.
          </li>
          <li>
            Rates carry Wilson 95% intervals. Differences use a paired bootstrap over tasks; p-values are exact McNemar
            tests, Holm-corrected within each experiment ({e08Tests} comparisons for look-alike tools, {e10Tests} for
            tool lists). We call a difference significant when the adjusted p is below 0.05.
          </li>
          <li>
            Look-alikes were chosen by embedding similarity (bge-small) to the expected tool and never include the
            task&apos;s other reference tools. Some may be valid alternatives, so the strict rate understates how often
            the model chose something workable.
          </li>
          <li>
            Definitions come from public catalogs. Every expected tool had a recovered definition, most of them the
            nearest published version rather than the exact one MCP-Atlas used. Some other tools have only a name: 67 of
            the 220, and about one in five of the tools shown in the task&apos;s own lists.
          </li>
          <li>
            The wording experiment is a half-fraction design: each main effect is aliased with a three-way interaction.
          </li>
          <li>
            Tool lists were presented in a fixed shuffled order per task. Costs use list prices as of{" "}
            {formatDate(`${run.pricesAsOf}T12:00:00Z`)} and assumed cache multiples.
          </li>
          <li>
            MCP-Atlas is one benchmark, built to exercise many servers. No JaguarAI or {site.name} production data was
            used.
          </li>
        </ul>
        <Table caption="Every paired comparison: share of tasks matching the expected tool">
          <THead>
            <TR>
              <TH scope="col">Comparison</TH>
              <TH scope="col" numeric>
                A
              </TH>
              <TH scope="col" numeric>
                B
              </TH>
              <TH scope="col" numeric>
                A − B (95% CI)
              </TH>
              <TH scope="col" numeric>
                Adjusted p
              </TH>
            </TR>
          </THead>
          <TBody>
            {d.tests.map((t) => (
              <TR key={t.id}>
                <TD className="min-w-56">{testLabel(t)}</TD>
                <TD numeric>{pct0(t.meanA)}</TD>
                <TD numeric>{pct0(t.meanB)}</TD>
                <TD numeric>
                  {points(t.diff)} ({pointsRange(t.low, t.high)})
                </TD>
                <TD numeric>{pValue(t.pHolm)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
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
            . Every response, with its tool call, stop reason and token usage, is in the{" "}
            <a href={d.repository} className={link} rel="noopener noreferrer">
              lab&apos;s repository
            </a>
            , along with the request plans and the code. The run itself is a{" "}
            <a href={run.workflowRun} className={link} rel="noopener noreferrer">
              public GitHub Actions run
            </a>{" "}
            from commit <code className="font-mono text-xs break-all text-text">{run.runCommit.slice(0, 12)}</code>; its
            results were committed as{" "}
            <code className="font-mono text-xs break-all text-text">{run.resultsCommit.slice(0, 12)}</code>.
          </p>
        </Prose>
        <CodeBlock
          language="bash"
          code={[
            `git clone ${repoRoot}.git`,
            `cd ${repoRoot.split("/").pop()}/${labPath}`,
            "python3.13 -m venv .venv && .venv/bin/pip install -r requirements.lock 'anthropic>=2.21,<3'",
            "python run.py infer-analyze           # re-scores the published responses; no API calls",
            `python run.py infer --model ${run.model} --estimate-only`,
            `python run.py infer --model ${run.model} --approved-budget-usd 1.50   # paid; needs ANTHROPIC_API_KEY`,
          ].join("\n")}
        />
        <Prose>
          <p>
            The request plans are committed, so a new run needs neither the source datasets nor embeddings. It resumes
            from the responses already on disk and never sends a finished request twice. These tables were generated
            from commit <code className="font-mono text-xs break-all text-text">{d.codeCommit.slice(0, 12)}</code>.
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
            <Link href={COST_NOTE} className={link}>
              What it costs to show an AI agent its tools
            </Link>{" "}
            <span className="text-sm text-text-subtle">— the modelled costs these runs check</span>
          </li>
          <li className="break-words">
            <Link href={COMPANION} className={link}>
              What AI agents need, what exists, and how they find it
            </Link>{" "}
            <span className="text-sm text-text-subtle">
              — the retrieval benchmark, taxonomy and dataset attributions
            </span>
          </li>
          <li className="break-words">
            <a href={PRICING} className={link} rel="noopener noreferrer">
              Anthropic, Claude API pricing
            </a>{" "}
            <span className="text-sm text-text-subtle">— list prices used for the cost figures</span>
          </li>
        </ol>
      </section>
    </div>
  );
}
