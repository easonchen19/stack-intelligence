import { z } from "zod";

/**
 * Feature availability. A feature is `live` only when it works end to end in
 * the deployed environment. UI must never present `private_beta` or `planned`
 * features as generally available.
 */
export const Availability = z.enum(["live", "private_beta", "planned"]);
export type Availability = z.infer<typeof Availability>;
