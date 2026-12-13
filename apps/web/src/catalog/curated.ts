/**
 * Reviewed tool → capability mappings, keyed by `<registry name>/<tool name>`.
 * Curated mappings replace keyword matches for that tool and are labelled
 * "Reviewed by Stack Intelligence" in the UI. Add entries only after reading
 * the tool's description and schema.
 */
export const CURATED_TOOL_CAPABILITIES: Readonly<Record<string, readonly { capability: string; note: string }[]>> = {
  // Reviewed 2026-12-13 against tools/list from https://mcp.exa.ai/mcp (server 3.7.0).
  "ai.exa/exa/web_search_exa": [
    { capability: "web-search", note: "Takes a query and returns content from top search results" },
  ],
  // Its description mentions web_search_exa, which made the keyword classifier
  // also tag it as web search. It reads given URLs; it doesn't search.
  "ai.exa/exa/web_fetch_exa": [
    { capability: "web-extraction", note: "Takes URLs and returns page content as clean markdown" },
  ],
};
