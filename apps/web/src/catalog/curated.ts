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

export interface CuratedServerMapping {
  capability: string;
  note: string;
}

/**
 * Reviewed server → capability mappings, keyed by registry name. Added only
 * after reading the server's registry entry (and its tools/list, where
 * observed). For a listed server these replace keyword matches entirely, so a
 * wrong keyword hit (e.g. Sentry as project management) disappears. The note
 * says what the mapping rests on. Reviewed 2026-12-14 against registry
 * descriptions; a server missing from the registry is skipped and reported by
 * `catalog curate`.
 */
export const CURATED_SERVER_CAPABILITIES: Readonly<Record<string, readonly CuratedServerMapping[]>> = {
  "ai.exa/exa": [
    {
      capability: "web-search",
      note: "Registry: “web search, content fetching, and multi-step research”; web_search_exa observed",
    },
    {
      capability: "web-extraction",
      note: "Registry: “content fetching”; web_fetch_exa observed returning page markdown",
    },
  ],
  "io.github.firecrawl/firecrawl-mcp-server": [
    { capability: "web-extraction", note: "Registry: “Search, scrape, and crawl the web”" },
    { capability: "web-search", note: "Registry: “Search, scrape, and crawl the web”" },
  ],
  "io.github.tavily-ai/tavily-mcp": [
    { capability: "web-search", note: "Registry: “advanced web search using Tavily”" },
  ],
  "io.github.brave/brave-search-mcp-server": [
    { capability: "web-search", note: "Registry: “Brave Search MCP Server: web results, images, videos…”" },
  ],
  "ai.perplexity/mcp-server": [
    { capability: "web-search", note: "Registry: “Real-time web search, reasoning, and research”" },
  ],
  "com.apify/apify-mcp-server": [
    { capability: "web-extraction", note: "Registry: “Extract data from any website with … scrapers, crawlers”" },
  ],
  "io.github.browserbase/mcp-server-browserbase": [
    { capability: "browser-automation", note: "Registry: “AI web browser automation using Browserbase and Stagehand”" },
  ],
  "com.microsoft/playwright-cloud-browsers": [
    {
      capability: "browser-automation",
      note: "Registry: “Managed Playwright cloud browsers for … browser automation”",
    },
  ],
  "io.github.microsoft/playwright-mcp": [
    { capability: "browser-automation", note: "Registry: “Playwright Tools for MCP”" },
  ],
  "com.supabase/mcp": [
    { capability: "database", note: "Registry: “interacting with the Supabase platform”, a managed Postgres platform" },
  ],
  "com.neon/mcp": [{ capability: "database", note: "Registry: “managing Neon projects and … Postgres databases”" }],
  "io.prisma/mcp": [{ capability: "database", note: "Registry: “Manage Prisma Postgres”" }],
  "io.github.upstash/upstash-mcp-server": [
    { capability: "database", note: "Registry: “Hosted Upstash MCP server: Redis, QStash, Workflow, Vector, Search…”" },
    { capability: "vector-search", note: "Registry lists Upstash Vector among the hosted services" },
  ],
  "com.airtable/mcp": [{ capability: "database", note: "Registry: “database and operations layer for agents”" }],
  "io.github.mongodb-js/mongodb-mcp-server": [
    { capability: "database", note: "Registry: “search and manage databases”" },
  ],
  "io.github.github/github-mcp-server": [
    { capability: "code-hosting", note: "Registry: “manage repos, issues, PRs, and workflows”" },
  ],
  "com.gitlab/mcp": [
    { capability: "code-hosting", note: "Registry: “Official GitLab MCP Server” (GitLab is a code host)" },
  ],
  "app.linear/linear": [
    { capability: "project-management", note: "Registry: “Find and manage issues, projects, and documents”" },
  ],
  "com.monday/monday.com": [
    { capability: "project-management", note: "Registry: “MCP server for monday.com integration” (work management)" },
  ],
  "com.notion/mcp": [
    {
      capability: "documentation",
      note: "Registry: “search, read, and update your Notion workspace” (knowledge base)",
    },
    { capability: "project-management", note: "Registry: “search, read, and update your Notion workspace”" },
  ],
  "com.atlassian/atlassian-mcp-server": [
    {
      capability: "project-management",
      note: "Registry: “Jira, Confluence, Loom … search, create, and manage your work”",
    },
    { capability: "documentation", note: "Registry: Confluence search (knowledge base)" },
  ],
  "io.github.getsentry/sentry-mcp": [
    { capability: "observability", note: "Registry: “error monitoring, issue tracking, and debugging”" },
  ],
  "com.posthog/mcp": [
    { capability: "analytics", note: "Registry: “Query analytics, manage feature flags and experiments”" },
    { capability: "observability", note: "Registry: “investigate errors in PostHog”" },
  ],
  "com.amplitude/mcp-server": [
    { capability: "analytics", note: "Registry: “Search, access, and get insights on your Amplitude data”" },
  ],
  "com.stripe/mcp": [{ capability: "payments", note: "Registry: “tools for customers, products, payments, and more”" }],
  "io.github.upstash/context7": [{ capability: "documentation", note: "Registry: “Up-to-date docs for AI agents”" }],
  "com.microsoft/microsoft-learn-mcp": [
    { capability: "documentation", note: "Registry: “real-time, trusted docs & code samples”" },
  ],
  "com.resend/mcp": [{ capability: "email", note: "Registry: “Send and receive emails, and manage contacts…”" }],
  "com.vercel/vercel-mcp": [
    { capability: "cloud-infrastructure", note: "Registry: “An MCP server for Vercel” (deployment platform)" },
  ],
};
