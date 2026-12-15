"""Capability taxonomy v1.1 (act-2026.12.1): hierarchical, multi-label, lexical rules.

Each leaf capability has an anchored regex over the tool text (name split on _-./camelCase, plus
description). An assignment records the matched terms as evidence. Rules are deliberately
conservative: an unmatched tool is labelled `unclassified`, never forced into a category.

Categories evolved from the brief's initial list on evidence from MCP-Atlas and ATE:
`agent_automation` (ATE's "new work" clusters), `specialized_data` (sports/entertainment/culture
APIs that are 4 of MCP-Atlas's 40 servers) and `language_services` (translation).

v1.1 (act-2026.12.1): after the first pass left 47% of introspected definitions unclassified, the
most frequent unclassified name tokens were generic resource words (task, project, user, account,
webhook, config, workspace). Added the evolved parent `platform_administration` and widened
`task_management` to bare task/project/milestone/sprint words. These generic words match only in
the tool NAME (the segment before " . "), because in descriptions they are too common to be
evidence (e.g. a web search tool that "finds user profiles"). Both changes are recorded here so
the review sample can measure whether they raised recall at the cost of precision.
"""
from __future__ import annotations

import re

TAXONOMY_VERSION = "act-2026.12.1"

# leaf_id: (parent_id, label, pattern)
W = r"\b"  # word boundary (Rust-regex compatible; text is lower-cased and space-normalized)
LEAVES: dict[str, tuple[str, str, str]] = {
    # information retrieval
    "web_search": ("information_retrieval", "Web search", rf"{W}(web ?search|search (the )?(web|internet)|search engine|serp|google search|bing|brave search|duckduckgo|tavily|exa search|web results)"),
    "web_extraction": ("information_retrieval", "Web extraction and crawling", rf"{W}(fetch (a |the )?(url|web ?page|page|website|content)|scrap(e|es|ing|er)|crawl(s|er|ing)?|extract (content|text|data) from (a |the )?(url|web|page|website)|html to markdown|readability|web ?page content|get (page|url) content|firecrawl)"),
    "reference_lookup": ("information_retrieval", "Encyclopedic and reference lookup", rf"{W}(wikipedia|wiki article|encyclop|dictionary|definition of|thesaurus|wikidata)"),
    "news": ("information_retrieval", "News and current events", rf"{W}(news|headlines|articles? feed|rss)"),
    # document intelligence
    "document_parsing": ("document_intelligence", "Document parsing and OCR", rf"{W}(pdf|ocr|docx|parse (a |the )?document|extract text from|spreadsheet file|read (a |the )?document|document (parsing|extraction))"),
    "document_generation": ("document_intelligence", "Document generation", rf"{W}(generate (a |the )?(pdf|document|report|slides?)|create (a |the )?(pdf|docx|presentation)|render markdown|convert (to|into) pdf)"),
    # databases
    "sql_query": ("database_operations", "SQL databases", rf"{W}(sql|postgres|mysql|sqlite|bigquery|snowflake|clickhouse|duckdb|query (the )?database|database quer|tables? schema|execute query)"),
    "nosql_query": ("database_operations", "NoSQL and document stores", rf"{W}(mongo(db)?|redis|dynamodb|firestore|cassandra|elasticsearch|opensearch|couchbase|collection(s)? (in|of) (the )?database|aggregat(e|ion) pipeline)"),
    "vector_store": ("database_operations", "Vector and semantic stores", rf"{W}(vector (store|database|db|search|index)|embeddings? (store|index|search)|pinecone|qdrant|weaviate|chroma|milvus|pgvector)"),
    # software engineering
    "code_hosting": ("software_engineering", "Code hosting, issues and pull requests", rf"{W}(github|gitlab|bitbucket|pull requests?|merge requests?|repositor(y|ies)|issues? (tracker|comment)|commit(s)? (history|list)|code search|gist)"),
    "version_control": ("software_engineering", "Local version control", rf"{W}(git (status|diff|log|commit|add|checkout|branch|reset|show|init)|working tree|staged changes)"),
    "code_execution": ("software_engineering", "Code execution and sandboxes", rf"{W}(execute (python|javascript|code|script)|run (python|code|script|a snippet)|code (interpreter|execution|runner)|sandbox|jupyter|notebook cell|repl)"),
    "developer_docs": ("software_engineering", "Library and API documentation", rf"{W}(library (docs|documentation)|api (docs|documentation|reference)|package documentation|context7|npm package|pypi package|sdk docs)"),
    "ci_cd": ("software_engineering", "Build, CI and deployment", rf"{W}(ci/cd|pipelines? (run|job)|github actions|deploy(ment|s)?|build (logs|status)|vercel|netlify|release)"),
    # browser automation
    "browser_control": ("browser_automation", "Browser control", rf"{W}(browser|navigate to|click (on )?(the )?(element|button|link)|playwright|puppeteer|selenium|dom element|fill (the )?form|screenshot of (the )?(page|website))"),
    # communication
    "messaging": ("communication", "Team messaging and chat", rf"{W}(slack|discord|telegram|microsoft teams|whatsapp|chat message|send (a )?message|channel(s)? (history|messages)|post (a )?message|direct message)"),
    "email": ("communication", "Email", rf"{W}(e-?mail|gmail|outlook|inbox|mailbox|smtp|imap)"),
    "voice_sms": ("communication", "Phone, SMS and voice", rf"{W}(sms|text message|phone call|voice call|twilio)"),
    # knowledge management
    "notes_wiki": ("knowledge_management", "Notes, wikis and pages", rf"{W}(notion|obsidian|confluence|evernote|knowledge base|wiki page|notes?(book)?s? (page|database))"),
    "agent_memory": ("knowledge_management", "Agent memory and knowledge graphs", rf"{W}(knowledge graph|memor(y|ies)|remember|entities and relations|observations? (to|about) entit)"),
    # productivity
    "calendar": ("productivity", "Calendar and scheduling", rf"{W}(calendar|schedul(e|ing) (a )?(meeting|event)|events? (list|create)|availability|appointment)"),
    "task_management": ("productivity", "Tasks and project management", rf"{W}(jira|linear|asana|trello|todoist|clickup|monday\.com|project management|kanban)|^[^.]*{W}(tasks?|to-?dos?|projects?|milestones?|sprints?|tickets?)\b"),
    "spreadsheets": ("productivity", "Spreadsheets and tabular apps", rf"{W}(spreadsheet|google sheets|excel|airtable|rows? (in|of) (a |the )?(table|sheet)|base(s)? and tables)"),
    "file_storage": ("productivity", "Files and storage", rf"{W}(file ?system|directory|directories|read (a |the )?file|write (a |the )?file|list files|google drive|dropbox|onedrive|s3 bucket|upload (a )?file|download (a )?file)"),
    # finance
    "payments": ("financial_operations", "Payments and billing", rf"{W}(stripe|payment|invoice|billing|subscription(s)? (plan|charge)|checkout session|refund)"),
    "market_data": ("financial_operations", "Market and price data", rf"{W}(stock(s)? (price|quote)|ticker|exchange rate|forex|market data|crypto(currency)? price|ohlc|candlestick|time series (of|for) (stock|price)|twelve ?data)"),
    "blockchain": ("financial_operations", "Blockchain and on-chain data", rf"{W}(blockchain|on-?chain|wallet address|token balance|ethereum|solana|bitcoin|smart contract|nft|alchemy)"),
    "accounting": ("financial_operations", "Accounting and finance records", rf"{W}(accounting|ledger|bookkeeping|quickbooks|xero|expense(s)? report|transactions? history)"),
    # analytics
    "calculation": ("data_analytics", "Calculation and math", rf"{W}(calculat(e|or|ion)|arithmetic|math(ematical)? expression|evaluate (an )?expression|compute (the )?(sum|average|mean))"),
    "data_analysis": ("data_analytics", "Data analysis and visualization", rf"{W}(analy[sz]e (the )?data|data analysis|statistic(s|al)|chart|plot|visuali[sz]|dataframe|pandas|csv (file|data))"),
    "web_analytics": ("data_analytics", "Product and web analytics", rf"{W}(google analytics|page ?views|mixpanel|amplitude|posthog|seo (audit|analysis)|traffic (data|analytics))"),
    # infrastructure
    "cloud_resources": ("infrastructure_operations", "Cloud resources and Kubernetes", rf"{W}(aws|azure|gcp|google cloud|kubernetes|k8s|kubectl|docker|container(s)?|terraform|ec2|lambda function|cloudflare)"),
    "observability": ("infrastructure_operations", "Monitoring and observability", rf"{W}(monitor(ing)?|metrics|logs? (search|query)|alert(s|ing)?|incident(s)?|sentry|datadog|grafana|prometheus|uptime|trac(e|es|ing))"),
    "shell_system": ("infrastructure_operations", "Shell and system commands", rf"{W}(shell command|terminal|run (a )?command|execute (a )?command|bash|cli command|process(es)? (list|kill)|system (info|command))"),
    "domain_network": ("infrastructure_operations", "Domains, DNS and network lookup", rf"{W}(whois|dns|domain (name|registration|lookup|availability)|ip address|geolocat(e|ion) (an )?ip|ssl certificate|port scan)"),
    # commerce
    "ecommerce": ("commerce", "E-commerce and catalogs", rf"{W}(shopify|woocommerce|product catalog|shopping|cart|orders?( list)?|inventory|amazon product|e-?commerce|store(front)?)"),
    "crm_marketing": ("commerce", "CRM, sales and marketing", rf"{W}(crm|hubspot|salesforce|lead(s)?|contacts? (list|record)|deal(s)? (pipeline|stage)|campaign(s)?|newsletter|marketing)"),
    # media
    "image": ("media_processing", "Images", rf"{W}(image(s)?|photo(s)?|picture|png|jpe?g|thumbnail|dall-?e|stable diffusion|midjourney)"),
    "audio_speech": ("media_processing", "Audio and speech", rf"{W}(audio|speech|text to speech|tts|transcri(be|ption)|voice|podcast|music|spotify)"),
    "video": ("media_processing", "Video", rf"{W}(video(s)?|youtube|stream(ing)? (video)|mp4|clip(s)?)"),
    # language
    "translation": ("language_services", "Translation and language", rf"{W}(translat(e|ion|or)|language detection|detect (the )?language|glossar(y|ies)|deepl|lara)"),
    # geographic
    "maps_places": ("geographic_intelligence", "Maps, places and routing", rf"{W}(google maps|openstreetmap|osm|geocod(e|ing)|reverse geocod|directions|route(s|planning)?|distance matrix|places? (search|details|nearby)|latitude|longitude|coordinates|national parks?)"),
    "weather": ("geographic_intelligence", "Weather and climate", rf"{W}(weather|forecast|temperature|precipitation|climate|air quality)"),
    # science
    "academic_literature": ("scientific_research", "Academic literature", rf"{W}(arxiv|pubmed|scholar|papers?|citation(s)?|doi|preprint|journal(s)?|semantic scholar|openalex|crossref)"),
    "biomedical": ("scientific_research", "Clinical and biomedical data", rf"{W}(clinical trial(s)?|clinicaltrials|drug(s)?|gene(s)?|protein(s)?|patient(s)?|disease(s)?|medical|fda|biomedical)"),
    # security
    "security_scanning": ("security_compliance", "Security scanning and threat intel", rf"{W}(vulnerabilit(y|ies)|cve|malware|threat intel|security scan|penetration|exploit|virustotal|shodan)"),
    "identity_access": ("security_compliance", "Identity, secrets and access", rf"{W}(authenticat(e|ion)|oauth|api keys?|secrets? (manager|vault)|permissions? (for|of) (user|role)|iam|access control|password(s)?)"),
    "compliance": ("security_compliance", "Compliance and policy", rf"{W}(compliance|gdpr|soc ?2|hipaa|audit log|policy (check|evaluation))"),
    # platform administration (evolved, v1.1)
    "account_admin": ("platform_administration", "Users, accounts and workspace administration", rf"^[^.]*{W}(users?|accounts?|profiles?|members?|teams?|organi[sz]ations?|orgs?|workspaces?|tenants?|roles?)\b"),
    "configuration_webhooks": ("platform_administration", "Configuration, settings and webhooks", rf"^[^.]*{W}(config(uration)?s?|settings?|preferences|webhooks?|environment variables?|feature flags?|integrations?)\b"),
    # agent automation (evolved)
    "agent_orchestration": ("agent_automation", "Agents, LLMs and workflow automation", rf"{W}(llm|language model|prompt(s)?|agent(s)?|zapier|n8n|make\.com|workflow automation|trigger(s)? (a )?workflow|automation)"),
    # specialized data (evolved)
    "sports": ("specialized_data", "Sports data", rf"{W}(nba|nfl|mlb|nhl|soccer|football|basketball|formula 1|f1|race results?|standings|players? stats|teams? (list|stats))"),
    "entertainment": ("specialized_data", "Entertainment and media catalogs", rf"{W}(movie(s)?|film(s)?|tv (show|series)|anime|manga|book(s)?|games?|imdb|tmdb|open library)"),
    "culture_heritage": ("specialized_data", "Museums and cultural collections", rf"{W}(museum|artwork(s)?|art collection|rijksmuseum|metropolitan museum|met museum|gallery|heritage)"),
}

PARENTS = {
    "information_retrieval": "Information retrieval", "document_intelligence": "Document intelligence",
    "database_operations": "Database operations", "software_engineering": "Software engineering",
    "browser_automation": "Browser automation", "communication": "Communication",
    "knowledge_management": "Knowledge management", "productivity": "Productivity",
    "financial_operations": "Financial operations", "data_analytics": "Data analytics",
    "infrastructure_operations": "Infrastructure operations", "commerce": "Commerce",
    "media_processing": "Media processing", "language_services": "Language services",
    "geographic_intelligence": "Geographic intelligence", "scientific_research": "Scientific research",
    "security_compliance": "Security and compliance", "agent_automation": "Agent and workflow automation",
    "specialized_data": "Specialized data APIs", "platform_administration": "Platform administration",
}
EVOLVED = {"agent_automation", "specialized_data", "language_services", "platform_administration"}

_CAMEL = re.compile(r"(?<=[a-z0-9])(?=[A-Z])")


def normalize_text(name: str | None, description: str | None, max_desc: int = 600) -> str:
    n = _CAMEL.sub(" ", name or "")
    n = re.sub(r"[_\-./:]+", " ", n)
    d = (description or "")[:max_desc]
    return re.sub(r"\s+", " ", f"{n} . {d}").lower().strip()


# --- attributes ------------------------------------------------------------------------------
ACTIONS = [
    ("delete", r"^(delete|remove|destroy|drop|purge|archive|revoke|cancel|unsubscribe)"),
    ("create", r"^(create|add|insert|new|post|publish|upload|register|generate|make|open|start|schedule|book|invite)"),
    ("update", r"^(update|edit|modify|set|patch|rename|move|merge|assign|enable|disable|toggle|replace|change|apply|close|reopen|approve|mark|tag|label|star|pin|resolve)"),
    ("send", r"^(send|reply|forward|notify|email|message|share|broadcast|comment)"),
    ("execute", r"^(run|execute|exec|invoke|call|trigger|deploy|build|launch|eval|evaluate|compile|test|install|restart|stop|kill)"),
    ("navigate", r"^(navigate|click|scroll|type|press|hover|select|fill|go|goto|browse|screenshot|wait)"),
    ("search", r"^(search|find|query|aggregate|lookup|look up|discover|match|filter|resolve|autocomplete|suggest)"),
    ("read", r"^(get|list|read|fetch|retrieve|show|view|describe|download|export|check|count|inspect|load|browse|whois|calculate|analyze|analyse|summarize|summarise|extract|parse|translate|convert|compare|validate|verify|status|info|explain|recommend|estimate|predict|detect)"),
]
WRITE_ACTIONS = {"delete", "create", "update", "send", "execute"}


def action_of(tool_name: str | None) -> tuple[str, str | None, str | None]:
    """(action, verb, target_entity) from the tool name, e.g. github_list_issues -> (read, list, issues)."""
    words = [w for w in re.split(r"[_\-./:\s]+", _CAMEL.sub(" ", tool_name or "").lower()) if w]
    for i, w in enumerate(words):
        for action, pat in ACTIONS:
            if re.match(pat + r"$", w):
                target = " ".join(words[i + 1:i + 3]) or None
                return action, w, target
    return "unknown", None, None


def rw_class(action: str) -> str:
    if action in WRITE_ACTIONS:
        return "write_or_side_effect"
    if action in ("read", "search", "navigate"):
        return "read" if action != "navigate" else "interactive"
    return "unknown"
