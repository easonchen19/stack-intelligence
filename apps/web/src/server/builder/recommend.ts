import "server-only";
import { decomposeWithRules } from "@/builder/decompose";
import { compose } from "@/builder/engine";
import type { BuilderState } from "@/builder/state";
import type { Recommendation, Requirements } from "@/builder/types";
import { decomposeWithLlm, llmDecompositionEnabled } from "./llm-decompose";
import { retrieveCandidates } from "./retrieve";

/**
 * The recommendation pipeline: decompose → retrieve → filter → compose → rank
 * → explain. Retrieval reads only our catalog, so every recommended server is
 * a real registry entry. Decomposition uses the LLM only when configured; the
 * rule-based fallback is labelled, never presented as an AI result.
 */
export async function recommend(state: BuilderState): Promise<Recommendation> {
  const opts = {
    priority: state.priority ?? undefined,
    add: state.need,
    drop: state.drop,
    remoteOnly: !state.local,
  };
  let requirements: Requirements = decomposeWithRules(state.intent, opts);
  if (state.intent && llmDecompositionEnabled()) {
    const llm = await decomposeWithLlm(state.intent, opts);
    if (llm.ok) requirements = llm.requirements;
    else requirements.decomposition.note = `${llm.reason}; rule-based decomposition used`;
  }
  const caps = requirements.capabilities.map((c) => c.capability);
  const candidates = await retrieveCandidates(caps, state.use);
  return compose({
    requirements,
    candidates,
    pinned: state.use,
    skipped: state.skip,
    toolSelections: state.tools,
  });
}
