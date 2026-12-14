import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { DecomposeOptions } from "@/builder/decompose";
import { decomposerSystemPrompt, LlmDecomposition, requirementsFromLlm } from "@/builder/llm-output";
import type { Requirements } from "@/builder/types";

/**
 * Optional LLM intent decomposition (Anthropic Claude). Off unless
 * SI_INTENT_LLM=anthropic and ANTHROPIC_API_KEY are set on the server. Any
 * failure (no key, timeout, refusal, invalid or ungrounded output) returns a
 * reason instead of requirements, and the caller uses the rule-based
 * decomposer, labelled as such. The objective is sent to Anthropic only when
 * this is enabled.
 */
export const INTENT_MODEL = "claude-opus-5-5";

export function llmDecompositionEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.SI_INTENT_LLM === "anthropic" && Boolean(env.ANTHROPIC_API_KEY);
}

type ParseFn = (
  params: Record<string, unknown>,
  options?: { timeout?: number },
) => Promise<{
  stop_reason: string | null;
  parsed_output: unknown;
  model: string;
}>;

export type LlmResult = { ok: true; requirements: Requirements } | { ok: false; reason: string };

export async function decomposeWithLlm(objective: string, opts: DecomposeOptions, parse?: ParseFn): Promise<LlmResult> {
  const call: ParseFn =
    parse ??
    ((params, options) => {
      const client = new Anthropic({ maxRetries: 1 });
      return client.beta.messages.parse(params as never, options) as unknown as ReturnType<ParseFn>;
    });
  try {
    const response = await call(
      {
        model: INTENT_MODEL,
        max_tokens: 4000,
        // A simple extraction: low effort. On a policy decline the API retries
        // on its default fallback model inside the same call.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(LlmDecomposition) },
        system: decomposerSystemPrompt(),
        messages: [{ role: "user", content: `<objective>\n${objective}\n</objective>` }],
      },
      { timeout: 15_000 },
    );
    if (response.stop_reason === "refusal") return { ok: false, reason: "The model declined the request" };
    const parsed = LlmDecomposition.safeParse(response.parsed_output);
    if (!parsed.success) return { ok: false, reason: "The model returned output that failed validation" };
    const requirements = requirementsFromLlm(objective, parsed.data, response.model, opts);
    if (!requirements) return { ok: false, reason: "No capability in the model output was grounded in the objective" };
    return { ok: true, requirements };
  } catch (err) {
    const status = err instanceof Anthropic.APIError ? ` (HTTP ${err.status ?? "error"})` : "";
    return { ok: false, reason: `The model call failed${status}` };
  }
}
