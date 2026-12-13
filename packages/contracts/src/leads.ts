import { z } from "zod";
import { HttpsUrl } from "./primitives";

export const EarlyAccessSignup = z.object({
  email: z.email().max(254),
  role: z.enum(["agent_builder", "ai_engineer", "founder", "mcp_publisher", "devrel", "other"]).optional(),
  /** Optional, short. Stored with the signup; never sent to analytics. */
  useCase: z.string().trim().max(500).optional(),
  interests: z.array(z.enum(["research_updates", "benchmarks", "gateway_beta"])).max(3),
});
export type EarlyAccessSignup = z.infer<typeof EarlyAccessSignup>;

export const PublisherInquiry = z.object({
  company: z.string().trim().min(1).max(120),
  email: z.email().max(254),
  serverUrl: HttpsUrl,
  capabilities: z.array(z.string().trim().min(1).max(60)).min(1).max(10),
  objective: z.enum([
    "independent_evaluation",
    "capability_intelligence",
    "adoption_insights",
    "developer_distribution",
    "private_evaluation",
    "other",
  ]),
  message: z.string().trim().max(2000).optional(),
});
export type PublisherInquiry = z.infer<typeof PublisherInquiry>;
