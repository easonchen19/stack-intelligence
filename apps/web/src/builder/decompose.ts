import { CAPABILITIES, complementsOf, getCapability } from "@/catalog/taxonomy";
import type { AgentHandledNeed, CapabilityRequirement, Priority, Requirements, WriteNeed } from "./types";

/**
 * Rule-based intent decomposition: objective text → structured requirements.
 * Deterministic and explainable: every capability cites the phrase that
 * triggered it. This is the default decomposer and the fallback whenever an
 * LLM decomposer is not configured or returns invalid output.
 */
export const RULES_VERSION = "rules-v1";

const w = (body: string) => new RegExp(`\\b(?:${body})\\b`, "i");

/** Objective phrasing → capability. Ordered by capability for readability. */
const INTENT_RULES: readonly { capability: string; pattern: RegExp }[] = [
  {
    capability: "web-search",
    pattern: w(
      "search(?:es|ing)? the web|web search|research(?:es|ing)?|deep research|find (?:information|sources|news|articles|facts)|look(?:s|ing)? up|news|sources|market research|trends|fact[- ]check(?:s|ing)?|search engines?|google",
    ),
  },
  {
    capability: "web-extraction",
    pattern: w(
      "extract(?:s|ing|ion)?|scrap(?:e|es|ing)|crawl(?:s|ing)?|pricing(?: pages?)?|prices?|web ?pages?|websites?|site content|parse (?:html|pages)|(?:read|fetch)(?:s|es|ing)? (?:the )?(?:\\w+ ){0,3}(?:pages|articles|urls)|urls?",
    ),
  },
  {
    capability: "browser-automation",
    pattern: w(
      "fill(?:s|ing)? (?:out )?forms?|click(?:s|ing)?|log(?:s|ging)? in|headless|browser|screenshots?|navigat(?:e|es|ing)",
    ),
  },
  {
    capability: "academic-research",
    pattern: w(
      "papers?|academic|scholarly|literature(?: review)?|citations?|arxiv|pubmed|journals?|peer[- ]reviewed|preprints?",
    ),
  },
  {
    capability: "company-intelligence",
    pattern: w(
      "compan(?:y|ies)|competitors?|competitive|firmographics?|funding rounds?|startups?|sec filings?|filings|market maps?",
    ),
  },
  { capability: "crm-sales", pattern: w("crm|leads?|prospects?|salesforce|hubspot|sales pipeline|outreach|deals?") },
  {
    capability: "finance-data",
    pattern: w("stocks?|tickers?|crypto(?:currenc(?:y|ies))?|market data|exchange rates?|earnings|share prices?"),
  },
  { capability: "payments", pattern: w("payments?|invoices?|subscriptions?|billing|refunds?|stripe|checkout") },
  {
    capability: "database",
    pattern: w(
      "databases?|sql|postgres(?:ql)?|store(?:s|d)? (?:the )?(?:results|data|records|findings)|save(?:s|d)? (?:the )?(?:results|data|records)|historical|history|over time|track(?:s|ing)? (?:\\w+ )?changes|track(?:s|ing)? (?:them|it)|persist(?:s|ing)?|records",
    ),
  },
  { capability: "vector-search", pattern: w("embeddings?|semantic search|vectors?|rag|retrieval[- ]augmented") },
  {
    capability: "file-storage",
    pattern: w("files?|pdfs?|s3|google drive|dropbox|onedrive|uploads?|folders?|spreadsheets?"),
  },
  {
    capability: "analytics",
    pattern: w("analytics|product metrics|dashboards?|funnels?|conversion rates?|usage data"),
  },
  {
    capability: "documentation",
    pattern: w("documentation|docs|api references?|knowledge base|wiki|confluence|notion|internal docs"),
  },
  {
    capability: "code-hosting",
    pattern: w(
      "repo(?:s|sitory|sitories)?|pull requests?|prs?|github|gitlab|code review(?:s)?|commits?|codebases?|ci status|software engineering|coding agent",
    ),
  },
  {
    capability: "cloud-infrastructure",
    pattern: w("deploy(?:s|ing|ments?)?|kubernetes|aws|gcp|azure|cloud resources|infrastructure|containers?|vercel"),
  },
  {
    capability: "observability",
    pattern: w("logs?|errors?|incidents?|traces?|monitoring|sentry|alerts?|stack traces?|on[- ]call"),
  },
  {
    capability: "project-management",
    pattern: w("tickets?|issues?|tasks?|jira|linear|sprints?|backlog|project boards?|roadmap"),
  },
  {
    capability: "messaging",
    pattern: w("slack|microsoft teams|discord|chat messages?|notify (?:the )?team|post to slack"),
  },
  { capability: "email", pattern: w("emails?|inbox|gmail|outlook|newsletters?") },
  {
    capability: "calendar",
    pattern: w("calendars?|meetings?|schedul(?:e|es|ing)|book(?:s|ing)? (?:a )?(?:meeting|call)"),
  },
  {
    capability: "maps-location",
    pattern: w("maps?|addresses|geocod(?:e|ing)|directions|routes?|nearby|places|locations?"),
  },
  {
    capability: "media-generation",
    pattern: w(
      "generat(?:e|es|ing) images?|images?|text[- ]to[- ]speech|voice(?:over)?|audio|videos?|transcrib(?:e|es|ing)",
    ),
  },
  { capability: "design", pattern: w("figma|design files?|mockups?|ui designs?|design tokens?") },
];

/** Work the agent's own model does: no external tool is recommended for it. */
const AGENT_RULES: readonly { label: string; pattern: RegExp }[] = [
  { label: "Summarization", pattern: w("summari[sz](?:e|es|ing|ation)|summar(?:y|ies)|tl;?dr") },
  {
    label: "Comparison and analysis",
    pattern: w("compar(?:e|es|ing|ison)|analy[sz](?:e|es|ing|is)|evaluat(?:e|es|ing)"),
  },
  {
    label: "Writing and drafting",
    pattern: w("writ(?:e|es|ing) (?:an? |the )?(?:\\w+ )?(?:report|reports|brief|memo|summary)|draft(?:s|ing)?"),
  },
  {
    label: "Classification and ranking",
    pattern: w("classif(?:y|ies|ication)|categori[sz](?:e|es|ing)|rank(?:s|ing)?|prioriti[sz]e"),
  },
  { label: "Translation", pattern: w("translat(?:e|es|ing|ion)") },
];

/** Phrases that imply write actions on external systems. */
const WRITE_RULES: readonly { capability: string | null; pattern: RegExp }[] = [
  {
    capability: "database",
    pattern: w("stor(?:e|es|ing)|sav(?:e|es|ing)|persist(?:s|ing)?|insert(?:s|ing)?|writ(?:e|es) to"),
  },
  { capability: "email", pattern: w("send(?:s|ing)? (?:an? )?emails?|email (?:the|a) ") },
  {
    capability: "messaging",
    pattern: w("post(?:s|ing)? (?:to|in|on) slack|send(?:s|ing)? (?:a )?messages?|notif(?:y|ies)"),
  },
  {
    capability: "code-hosting",
    pattern: w(
      "(?:open|propos|creat)(?:e|es|s|ing)? (?:a )?(?:pr|pull request)s?|merg(?:e|es|ing)|push(?:es|ing)? commits?|comment(?:s|ing)? on",
    ),
  },
  {
    capability: "project-management",
    pattern: w(
      "creat(?:e|es|ing) (?:a )?(?:tickets?|issues?|tasks?)|updat(?:e|es|ing) (?:the )?(?:tickets?|issues?|tasks?)",
    ),
  },
  {
    capability: "calendar",
    pattern: w("book(?:s|ing)? (?:a )?(?:meeting|call)|schedul(?:e|es|ing) (?:a )?(?:meeting|call)"),
  },
  { capability: "payments", pattern: w("charg(?:e|es|ing)|refund(?:s|ing)?|creat(?:e|es|ing) (?:an? )?invoices?") },
  { capability: "cloud-infrastructure", pattern: w("deploy(?:s|ing)?") },
  { capability: null, pattern: w("upload(?:s|ing)?|delet(?:e|es|ing)|updat(?:e|es|ing) records?") },
];

const PRIORITY_RULES: readonly { priority: Priority; pattern: RegExp }[] = [
  { priority: "cost", pattern: w("cheap(?:est)?|low[- ]cost|inexpensive|on a budget|cost[- ]effective") },
  { priority: "speed", pattern: w("fast(?:est)?|low[- ]latency|quick(?:ly)?|real[- ]time") },
  { priority: "simplicity", pattern: w("simple|minimal|few(?:est)? tools|lightweight") },
];

export interface DecomposeOptions {
  priority?: Priority;
  /** Capabilities the user added (become required). */
  add?: readonly string[];
  /** Capabilities the user removed. */
  drop?: readonly string[];
  remoteOnly?: boolean;
}

const MAX_OBJECTIVE = 2000;

export function decomposeWithRules(objective: string, opts: DecomposeOptions = {}): Requirements {
  const text = objective.slice(0, MAX_OBJECTIVE);
  const drop = new Set(opts.drop ?? []);
  const capabilities: CapabilityRequirement[] = [];
  const seen = new Set<string>();

  for (const rule of INTENT_RULES) {
    const match = text.match(rule.pattern);
    if (match && !drop.has(rule.capability) && !seen.has(rule.capability)) {
      seen.add(rule.capability);
      capabilities.push({
        capability: rule.capability,
        required: true,
        source: { kind: "objective", phrase: match[0] },
      });
    }
  }
  for (const slug of opts.add ?? []) {
    if (getCapability(slug) && !seen.has(slug) && !drop.has(slug)) {
      seen.add(slug);
      capabilities.push({ capability: slug, required: true, source: { kind: "user" } });
    }
  }

  const suggestions = [
    ...new Set(capabilities.flatMap((c) => complementsOf(c.capability)).filter((s) => !seen.has(s) && !drop.has(s))),
  ].sort(bySlugOrder);

  const agentHandled: AgentHandledNeed[] = [];
  for (const rule of AGENT_RULES) {
    const match = text.match(rule.pattern);
    if (match) agentHandled.push({ label: rule.label, phrase: match[0] });
  }

  const writeNeeds: WriteNeed[] = [];
  for (const rule of WRITE_RULES) {
    const match = text.match(rule.pattern);
    if (match && (rule.capability === null || seen.has(rule.capability))) {
      writeNeeds.push({ capability: rule.capability, phrase: match[0] });
    }
  }

  const inferred = PRIORITY_RULES.find((r) => r.pattern.test(text))?.priority;
  return {
    objective: text,
    capabilities,
    suggestions,
    agentHandled,
    writeNeeds,
    priority: opts.priority ?? inferred ?? "quality",
    remoteOnly: opts.remoteOnly ?? true,
    decomposition: { method: "rules", version: RULES_VERSION },
  };
}

const ORDER = new Map(CAPABILITIES.map((c, i) => [c.slug, i]));
function bySlugOrder(a: string, b: string): number {
  return (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99);
}
