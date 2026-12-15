import type { EventProps, TrackableEvent } from "@/lib/analytics";
import type { BuilderState } from "./state";
import type { Recommendation } from "./types";

export type BuilderEvent = { name: TrackableEvent; props: EventProps };

/**
 * Funnel events for one builder render. Counts and flags only: never the
 * objective text, server names or tool names (docs/DATA_CONTRACTS.md).
 * - intent_submitted: an objective as given, with no customisation yet.
 * - stack_customized: the user changed priority, capabilities, servers or tools.
 * - recommendation_generated: a stack was computed.
 */
/** How many kinds of change the user made to the recommendation (0 = the objective as given). */
export function customizationCount(state: BuilderState): number {
  return [
    state.priority !== null,
    state.need.length > 0,
    state.drop.length > 0,
    state.use.length > 0,
    state.skip.length > 0,
    Object.keys(state.tools).length > 0,
    state.local,
  ].filter(Boolean).length;
}

export function builderEvents(state: BuilderState, rec: Recommendation): BuilderEvent[] {
  if (!state.intent) return [];
  const source = state.example ? "example" : "custom";
  const changes = customizationCount(state);
  const required = rec.coverage.filter((c) => c.required);
  return [
    changes === 0
      ? { name: "intent_submitted", props: { source } }
      : { name: "stack_customized", props: { source, changes } },
    {
      name: "recommendation_generated",
      props: {
        source,
        servers: rec.picks.length,
        required_total: required.length,
        required_covered: required.filter((c) => c.coveredBy !== null).length,
        engine: rec.engine,
      },
    },
  ];
}
