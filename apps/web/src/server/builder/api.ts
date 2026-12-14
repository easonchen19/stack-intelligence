import "server-only";
import { z } from "zod";
import { getCapability } from "@/catalog/taxonomy";
import { INELIGIBLE_LABELS, PRIORITIES, RANK_SIGNAL_LABELS, type Recommendation } from "@/builder/types";
import { MAX_INTENT, parseBuilderState, type BuilderState } from "@/builder/state";
import { site } from "@/lib/site";

/** Request body for /api/recommendations, /api/stacks and PATCH /api/stacks/:id. */
export const BuilderInput = z
  .object({
    objective: z.string().max(MAX_INTENT).default(""),
    priority: z.enum(PRIORITIES).optional(),
    need: z.array(z.string().max(64)).max(12).default([]),
    drop: z.array(z.string().max(64)).max(12).default([]),
    use: z.array(z.string().max(200)).max(20).default([]),
    skip: z.array(z.string().max(200)).max(20).default([]),
    tools: z.record(z.string().max(200), z.array(z.string().max(128)).max(50)).optional(),
    local: z.boolean().default(false),
    name: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export type BuilderInput = z.infer<typeof BuilderInput>;

export function stateFromInput(input: BuilderInput): BuilderState {
  return parseBuilderState({
    intent: input.objective,
    priority: input.priority,
    need: input.need,
    drop: input.drop,
    use: input.use,
    skip: input.skip,
    tools: Object.entries(input.tools ?? {})
      .slice(0, 20)
      .map(([server, list]) => `${server}~${list.join(",")}`),
    local: input.local ? "1" : undefined,
  });
}

const MAX_BODY = 16 * 1024;

export type ParsedBody<T> = { ok: true; data: T } | { ok: false; response: Response };

/** Reads a JSON body with a size limit and validates it. Errors never echo input. */
export async function readJson<T>(request: Request, schema: z.ZodType<T>): Promise<ParsedBody<T>> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY) return { ok: false, response: problem(413, "Request body is too large") };
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return { ok: false, response: problem(415, "Send application/json") };
  }
  const text = await request.text();
  if (text.length > MAX_BODY) return { ok: false, response: problem(413, "Request body is too large") };
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    return { ok: false, response: problem(400, "Body is not valid JSON") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => i.path.join(".") || "(body)"))].slice(0, 10);
    return { ok: false, response: problem(400, `Invalid request: ${fields.join(", ")}`) };
  }
  return { ok: true, data: parsed.data };
}

export function problem(status: number, error: string, headers: Record<string, string> = {}): Response {
  return Response.json({ error }, { status, headers: { "cache-control": "no-store", ...headers } });
}

export const NOTICE =
  "Candidate stack composed from public registry metadata and our reviewed capability mappings. " +
  "No part of it has been benchmark-tested yet. Cost and latency are not measured.";

const serverRef = (s: Recommendation["picks"][number]["server"]) => ({
  name: s.name,
  title: s.title,
  version: s.version,
  description: s.description,
  hasRemote: s.hasRemote,
  remoteTransports: s.remoteTransports,
  credentialsDeclared: s.credentialsDeclared,
  toolsObserved: s.tools.length,
  sourceUrl: s.sourceUrl,
});

/** Public JSON shape of a recommendation. Every claim carries its evidence. */
export function serializeRecommendation(rec: Recommendation) {
  return {
    engine: rec.engine,
    dataClass: "registry_metadata",
    notice: NOTICE,
    requirements: {
      objective: rec.requirements.objective,
      capabilities: rec.requirements.capabilities.map((c) => ({
        ...c,
        name: getCapability(c.capability)?.name ?? c.capability,
      })),
      suggestions: rec.requirements.suggestions,
      agentHandled: rec.requirements.agentHandled,
      writeNeeds: rec.requirements.writeNeeds,
      priority: rec.requirements.priority,
      priorityNote: rec.priorityUnmeasured
        ? "Cost and latency have not been measured for these candidates, so this priority does not change the order yet."
        : null,
      remoteOnly: rec.requirements.remoteOnly,
      decomposition: rec.requirements.decomposition,
    },
    stack: rec.picks.map((p) => ({
      server: serverRef(p.server),
      role: p.role,
      pinned: p.pinned,
      covers: p.covers,
      toolSelection: p.server.tools.length > 0 ? "explicit" : "pending_discovery",
      selectedTools: p.server.tools.length > 0 ? p.selectedTools : [],
      signals: p.signals.map((s) => ({ id: s, label: RANK_SIGNAL_LABELS[s] })),
      tiedWith: p.tiedWith,
      benchmark: { status: "not_tested", note: `${site.name} Lab has not run experiments for this server yet.` },
      evidence: p.claims,
    })),
    coverage: rec.coverage,
    alternatives: Object.fromEntries(
      Object.entries(rec.alternatives).map(([cap, alts]) => [
        cap,
        alts.map((a) => ({
          server: serverRef(a.server),
          covers: a.covers,
          signals: a.signals.map((s) => ({ id: s, label: RANK_SIGNAL_LABELS[s] })),
        })),
      ]),
    ),
    excluded: rec.excluded.map((e) => ({
      server: serverRef(e.server),
      capability: e.capability,
      reason: e.reason,
      explanation: INELIGIBLE_LABELS[e.reason],
    })),
    alternativeStacks: rec.alternativeStacks,
  };
}
