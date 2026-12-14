import { z } from "zod";
import { IsoDateTime } from "./primitives";
import { containsSecretLikeValue } from "./security";

/** The privacy-aware growth funnel. No other event names are accepted. */
export const GrowthEventName = z.enum([
  "research_viewed",
  "benchmark_compared",
  "intent_submitted",
  "recommendation_generated",
  "stack_customized",
  "integration_started",
  "integration_verified",
  "first_execution_completed",
  "workspace_returned",
  "outcome_reported",
  "publisher_inquiry_submitted",
  /** Early-access or research-update signup (Release 01 addition). */
  "signup_submitted",
]);
export type GrowthEventName = z.infer<typeof GrowthEventName>;

/**
 * Property keys that could carry confidential content. Marketing analytics
 * must never include task content, prompts, tool arguments, secrets or PII.
 */
export const FORBIDDEN_ANALYTICS_KEYS: readonly string[] = [
  "prompt",
  "objective",
  "intent",
  "query",
  "input",
  "arguments",
  "args",
  "output",
  "content",
  "message",
  "email",
  "name",
  "token",
  "secret",
  "password",
  "api_key",
  "apikey",
  "authorization",
];

const CampaignValue = z.string().min(1).max(100);

export const GrowthEvent = z
  .object({
    name: GrowthEventName,
    occurredAt: IsoDateTime,
    /** Random, rotating, non-identifying id. */
    anonymousId: z.string().regex(/^anon_[a-z0-9]{12,40}$/),
    /** Path only. Query strings and fragments are stripped before recording. */
    path: z.string().regex(/^\/[^?#]{0,299}$/),
    campaign: z
      .object({
        source: CampaignValue.optional(),
        medium: CampaignValue.optional(),
        campaign: CampaignValue.optional(),
        term: CampaignValue.optional(),
        content: CampaignValue.optional(),
      })
      .strict()
      .optional(),
    props: z.record(
      z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
      z.union([z.string().max(120), z.number().finite(), z.boolean()]),
    ),
  })
  .strict()
  .superRefine((event, ctx) => {
    for (const key of Object.keys(event.props)) {
      if (FORBIDDEN_ANALYTICS_KEYS.some((forbidden) => key === forbidden || key.includes(forbidden))) {
        ctx.addIssue({ code: "custom", path: ["props", key], message: `"${key}" may carry confidential content` });
      }
    }
    if (containsSecretLikeValue(event)) {
      ctx.addIssue({ code: "custom", message: "Analytics event appears to contain a secret value" });
    }
  });
export type GrowthEvent = z.infer<typeof GrowthEvent>;
