/**
 * Capability taxonomy: normalized functional roles that tools and servers can
 * play in an agent stack. Code is the source of truth; the ingestion CLI
 * upserts these rows into the `capabilities` table.
 *
 * Keywords drive the first-pass classifier (classify.ts). They match whole
 * words, case-insensitively, against publisher-supplied text, so mappings are
 * labelled "keyword-matched" in the UI and can contain false positives.
 * Functional similarity never implies two tools are interchangeable.
 */

export interface CapabilityDef {
  slug: string;
  name: string;
  category: CapabilityCategory;
  description: string;
  /** Regex sources (no anchors); matched with word boundaries, case-insensitive. */
  keywords: readonly string[];
}

export type CapabilityCategory = "Web & research" | "Data" | "Developer" | "Communication" | "Business" | "Media";

export const CAPABILITIES: readonly CapabilityDef[] = [
  {
    slug: "web-search",
    name: "Web search",
    category: "Web & research",
    description: "Query the open web or a search index and return ranked results with URLs and snippets.",
    keywords: [
      "web search(?:es)?",
      "search(?:ing)? the web",
      "internet search",
      "search engines?",
      "serp",
      "web results",
      "google search",
      "bing search",
      "brave search",
      "duckduckgo",
      "searxng",
      "real-time search",
    ],
  },
  {
    slug: "web-extraction",
    name: "Content extraction",
    category: "Web & research",
    description: "Fetch web pages or documents and turn them into clean text, markdown or structured data.",
    keywords: [
      "scrap(?:e|es|er|ers|ing)",
      "crawl(?:s|er|ers|ing)?",
      "web crawl(?:er|ing)?",
      "html to markdown",
      "web ?page content",
      "page content",
      "fetch(?:es|ing)? (?:an? |the )?(?:urls?|web ?pages?|websites?|web content)",
      "extract(?:s|ion|ing)? (?:content|data|text) from (?:urls?|web ?pages?|websites?|the web)",
      "content extraction",
      "web extraction",
    ],
  },
  {
    slug: "browser-automation",
    name: "Browser automation",
    category: "Web & research",
    description: "Drive a real or headless browser: navigate, click, fill forms and capture pages.",
    keywords: [
      "browser automation",
      "automat(?:e|es|ing) (?:the |a )?browsers?",
      "headless browsers?",
      "playwright",
      "puppeteer",
      "selenium",
      "chrome devtools",
      "browser control",
      "browserbase",
    ],
  },
  {
    slug: "academic-research",
    name: "Academic research",
    category: "Web & research",
    description: "Search and retrieve scholarly literature, papers, citations and metadata.",
    keywords: [
      "arxiv",
      "pubmed",
      "semantic scholar",
      "scholarly",
      "academic (?:papers?|research|literature|search)",
      "research papers?",
      "scientific (?:papers?|literature|articles?)",
      "openalex",
      "crossref",
      "google scholar",
      "citations?",
    ],
  },
  {
    slug: "company-intelligence",
    name: "Company intelligence",
    category: "Business",
    description: "Look up companies: profiles, filings, funding, competitors and firmographic data.",
    keywords: [
      "company (?:data|information|info|profiles?|research|intelligence|lookup)",
      "firmographics?",
      "crunchbase",
      "sec filings?",
      "edgar",
      "funding (?:data|rounds?)",
      "competitive intelligence",
      "competitors?",
    ],
  },
  {
    slug: "crm-sales",
    name: "CRM & sales",
    category: "Business",
    description: "Work with CRM records, pipelines, prospects and lead enrichment.",
    keywords: [
      "crm",
      "salesforce",
      "hubspot",
      "pipedrive",
      "lead (?:generation|enrichment|lists?)",
      "sales (?:leads|pipelines?|data|intelligence|prospecting)",
      "prospecting",
    ],
  },
  {
    slug: "finance-data",
    name: "Financial market data",
    category: "Business",
    description: "Quotes, prices and fundamentals for stocks, currencies and crypto assets.",
    keywords: [
      "stock (?:market|prices?|data|quotes?)",
      "stocks",
      "market data",
      "financial data",
      "crypto(?:currency)? (?:prices?|market|data)",
      "cryptocurrenc(?:y|ies)",
      "forex",
      "trading",
    ],
  },
  {
    slug: "payments",
    name: "Payments & billing",
    category: "Business",
    description: "Create and inspect payments, invoices, customers and subscriptions.",
    keywords: ["payments?", "stripe", "invoic(?:e|es|ing)", "billing", "paypal"],
  },
  {
    slug: "database",
    name: "Databases",
    category: "Data",
    description: "Query and modify relational, document and key-value databases.",
    keywords: [
      "postgres(?:ql)?",
      "mysql",
      "sqlite",
      "mongodb",
      "sql (?:database|queries|query)",
      "databases?",
      "supabase",
      "redis",
      "bigquery",
      "snowflake",
      "clickhouse",
      "dynamodb",
      "neo4j",
      "duckdb",
    ],
  },
  {
    slug: "vector-search",
    name: "Vector search & retrieval",
    category: "Data",
    description: "Store embeddings and retrieve semantically similar content for RAG.",
    keywords: [
      "vector (?:database|db|store|search)",
      "embeddings?",
      "semantic search",
      "rag",
      "retrieval-augmented",
      "pinecone",
      "qdrant",
      "weaviate",
      "chroma(?:db)?",
      "milvus",
      "pgvector",
    ],
  },
  {
    slug: "file-storage",
    name: "Files & storage",
    category: "Data",
    description: "Read and write files in local file systems, object storage or cloud drives.",
    keywords: [
      "file ?systems?",
      "files and directories",
      "s3",
      "object storage",
      "google drive",
      "dropbox",
      "onedrive",
      "file storage",
      "cloud storage",
    ],
  },
  {
    slug: "analytics",
    name: "Product & web analytics",
    category: "Data",
    description: "Query product, marketing and website analytics.",
    keywords: ["google analytics", "analytics", "mixpanel", "amplitude", "posthog", "plausible"],
  },
  {
    slug: "documentation",
    name: "Documentation & knowledge",
    category: "Developer",
    description: "Search technical documentation, API references and knowledge bases.",
    keywords: [
      "documentation",
      "api (?:docs|reference)",
      "docs search",
      "search(?:es|ing)? (?:the )?docs",
      "knowledge bases?",
      "developer docs",
      "llms\\.txt",
    ],
  },
  {
    slug: "code-hosting",
    name: "Code repositories",
    category: "Developer",
    description: "Read repositories, issues, pull requests and code review data on code hosts.",
    keywords: ["github", "gitlab", "bitbucket", "pull requests?", "git repositor(?:y|ies)", "code review"],
  },
  {
    slug: "cloud-infrastructure",
    name: "Cloud infrastructure",
    category: "Developer",
    description: "Inspect and manage cloud resources, containers and deployments.",
    keywords: [
      "aws",
      "azure",
      "gcp",
      "google cloud",
      "kubernetes",
      "k8s",
      "docker",
      "terraform",
      "cloudflare",
      "infrastructure",
      "vercel",
      "netlify",
      "heroku",
    ],
  },
  {
    slug: "observability",
    name: "Monitoring & observability",
    category: "Developer",
    description: "Read logs, metrics, traces, errors and incidents.",
    keywords: [
      "monitoring",
      "observability",
      "sentry",
      "datadog",
      "grafana",
      "prometheus",
      "new relic",
      "opentelemetry",
      "incidents?",
      "uptime",
    ],
  },
  {
    slug: "project-management",
    name: "Project & issue tracking",
    category: "Communication",
    description: "Create and update issues, tasks and project boards.",
    keywords: [
      "jira",
      "linear\\.app",
      "linear issues?",
      "asana",
      "trello",
      "clickup",
      "notion",
      "issue track(?:er|ers|ing)",
      "project management",
      "todoist",
      "monday\\.com",
    ],
  },
  {
    slug: "messaging",
    name: "Messaging",
    category: "Communication",
    description: "Read and send messages in team chat and messaging platforms.",
    keywords: ["slack", "discord", "telegram", "whatsapp", "microsoft teams", "sms", "mattermost", "chat messages?"],
  },
  {
    slug: "email",
    name: "Email",
    category: "Communication",
    description: "Search, read and send email.",
    keywords: ["e-?mails?", "gmail", "outlook", "smtp", "imap", "inbox(?:es)?"],
  },
  {
    slug: "calendar",
    name: "Calendar & scheduling",
    category: "Communication",
    description: "Read calendars and create or change events and bookings.",
    keywords: ["calendars?", "scheduling", "cal\\.com", "calendly", "appointments?"],
  },
  {
    slug: "maps-location",
    name: "Maps & location",
    category: "Data",
    description: "Geocode addresses, search places and compute routes.",
    keywords: [
      "google maps",
      "geocod(?:e|es|ing)",
      "openstreetmap",
      "mapbox",
      "geolocation",
      "location data",
      "places search",
    ],
  },
  {
    slug: "media-generation",
    name: "Image, audio & video",
    category: "Media",
    description: "Generate or transform images, speech, audio and video.",
    keywords: [
      "image generation",
      "generat(?:e|es|ing) images?",
      "text-to-image",
      "text-to-speech",
      "speech-to-text",
      "tts",
      "transcri(?:be|bes|bing|ption|ptions)",
      "video (?:generation|editing)",
      "dall-?e",
      "stable diffusion",
      "elevenlabs",
    ],
  },
  {
    slug: "design",
    name: "Design",
    category: "Media",
    description: "Read and modify design files, components and design tokens.",
    keywords: ["figma", "canva", "design (?:files?|systems?|tokens?)"],
  },
];

/**
 * Roles that commonly appear together in one stack. This is an editorial
 * composition rule, not measured evidence; the UI labels it as such.
 */
export const COMPLEMENTS: readonly (readonly [string, string])[] = [
  ["web-search", "web-extraction"],
  ["web-search", "browser-automation"],
  ["web-extraction", "database"],
  ["web-extraction", "vector-search"],
  ["web-extraction", "file-storage"],
  ["academic-research", "web-extraction"],
  ["academic-research", "vector-search"],
  ["company-intelligence", "web-search"],
  ["company-intelligence", "crm-sales"],
  ["code-hosting", "project-management"],
  ["code-hosting", "observability"],
  ["code-hosting", "cloud-infrastructure"],
  ["messaging", "project-management"],
  ["email", "calendar"],
];

const BY_SLUG = new Map(CAPABILITIES.map((c) => [c.slug, c]));

export function getCapability(slug: string): CapabilityDef | undefined {
  return BY_SLUG.get(slug);
}

export function complementsOf(slug: string): string[] {
  return COMPLEMENTS.flatMap(([a, b]) => (a === slug ? [b] : b === slug ? [a] : []));
}
