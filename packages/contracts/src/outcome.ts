import { z } from "zod";
import { DataOrigin } from "./experiment";
import { IsoDateTime } from "./primitives";

/**
 * Task outcome reported by a customer (API/SDK) or an evaluator. Successful MCP
 * calls alone never imply task success; outcomes must be reported explicitly.
 */
export const TaskOutcomeReport = z.object({
  /** Client-supplied key used to deduplicate repeated callbacks. */
  idempotencyKey: z.string().min(8).max(200),
  taskId: z.string().min(1).max(200),
  traceId: z.string().min(1).max(200),
  taskType: z.string().min(1).max(80).optional(),
  outcome: z.enum(["successful", "partial", "failed", "unknown"]),
  evaluationSource: z.enum(["customer_reported", "automated_check", "human_review", "llm_evaluator"]),
  qualityScore: z.number().min(0).max(1).optional(),
  evaluatorVersion: z.string().min(1).max(80).optional(),
  feedback: z.string().max(2000).optional(),
  origin: DataOrigin,
  reportedAt: IsoDateTime,
});
export type TaskOutcomeReport = z.infer<typeof TaskOutcomeReport>;
