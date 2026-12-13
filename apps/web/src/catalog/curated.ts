/**
 * Reviewed tool → capability mappings, keyed by `<registry name>/<tool name>`.
 * Curated mappings replace keyword matches for that tool and are labelled
 * "Reviewed by Stack Intelligence" in the UI. Add entries only after reading
 * the tool's description and schema.
 */
export const CURATED_TOOL_CAPABILITIES: Readonly<Record<string, readonly { capability: string; note: string }[]>> = {};
