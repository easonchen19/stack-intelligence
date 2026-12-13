-- Catalog schema: publishers, servers, tools, capabilities, sources, ingestion runs.
-- Language-neutral: the web app (TypeScript) and future Python services share it.
-- See docs/DATA_CONTRACTS.md, section "Catalog database".

create extension if not exists pg_trgm;

-- Where data comes from. `kind` is a SourceKind and `data_class` its DataClass
-- (packages/contracts/src/provenance.ts). test_fixture rows are synthetic.
create table catalog_sources (
  id          text primary key,
  kind        text not null,
  data_class  text not null check (data_class in (
                'registry_metadata', 'observed_public_config', 'controlled_experiment',
                'external_production_telemetry', 'synthetic_demo')),
  name        text not null,
  url         text not null check (url like 'https://%'),
  terms_url   text check (terms_url like 'https://%'),
  notes       text
);

-- One row per ingestion attempt, successful or not. Never deleted.
create table ingestion_runs (
  id               bigint generated always as identity primary key,
  source_id        text not null references catalog_sources(id),
  mode             text not null check (mode in ('full', 'incremental', 'discovery', 'classify', 'fixture')),
  status           text not null check (status in ('running', 'succeeded', 'failed')),
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  pages            integer not null default 0,
  records_seen     integer not null default 0,
  records_written  integer not null default 0,
  records_rejected integer not null default 0,
  error            text,
  params           jsonb not null default '{}'::jsonb
);
create index ingestion_runs_source_idx on ingestion_runs (source_id, started_at desc);

-- A registry namespace. `verification` records how the registry authenticates
-- publishing into it: a GitHub account (io.github.*) or a domain (reverse DNS).
create table publishers (
  namespace          text primary key,
  verification       text not null check (verification in ('github', 'domain')),
  display_name       text not null,
  first_observed_at  timestamptz not null,
  last_observed_at   timestamptz not null
);

-- Latest observed version of each registry server. `name` is the canonical
-- registry name (e.g. ai.exa/exa) and the public route key.
create table servers (
  name                  text primary key,
  namespace             text not null references publishers(namespace),
  source_id             text not null references catalog_sources(id),
  title                 text,
  description           text not null default '',
  version               text not null,
  status                text not null check (status in ('active', 'deprecated', 'deleted')),
  website_url           text,
  repository_url        text,
  repository_source     text,
  remotes               jsonb not null default '[]'::jsonb,
  packages              jsonb not null default '[]'::jsonb,
  remote_transports     text[] not null default '{}',
  package_registries    text[] not null default '{}',
  has_remote            boolean not null,
  credentials_declared  boolean not null,
  completeness          smallint not null check (completeness between 0 and 5),
  published_at          timestamptz,
  registry_updated_at   timestamptz,
  first_observed_at     timestamptz not null,
  last_observed_at      timestamptz not null,
  source_url            text not null check (source_url like 'https://%'),
  content_hash          text not null check (content_hash ~ '^sha256:[a-f0-9]{64}$'),
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', translate(name, './-_', '    ')), 'A') ||
    setweight(to_tsvector('english', description), 'B')
  ) stored
);
create index servers_search_idx on servers using gin (search);
create index servers_name_trgm_idx on servers using gin (name gin_trgm_ops);
create index servers_title_trgm_idx on servers using gin (title gin_trgm_ops);
create index servers_namespace_idx on servers (namespace);
create index servers_default_order_idx on servers (status, completeness desc, registry_updated_at desc);

-- Tools observed through authorized tools/list discovery. Descriptions and
-- schemas are publisher-supplied and untrusted: stored verbatim, rendered as text.
create table tools (
  server_name              text not null references servers(name) on delete cascade,
  name                     text not null,
  source_id                text not null references catalog_sources(id),
  title                    text,
  description              text not null default '',
  input_schema             jsonb not null,
  output_schema            jsonb,
  annotations              jsonb,
  server_version           text not null,
  server_reported_version  text,
  protocol_version         text,
  endpoint_url             text not null check (endpoint_url like 'https://%'),
  discovered_at            timestamptz not null,
  content_hash             text not null check (content_hash ~ '^sha256:[a-f0-9]{64}$'),
  search tsvector generated always as (
    setweight(to_tsvector('simple', translate(name, './-_', '    ')), 'A') ||
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', description), 'B')
  ) stored,
  primary key (server_name, name)
);
create index tools_search_idx on tools using gin (search);
create index tools_name_trgm_idx on tools using gin (name gin_trgm_ops);

-- Normalized functional roles. Defined in code (apps/web/src/catalog/taxonomy.ts)
-- and upserted by the ingestion CLI.
create table capabilities (
  slug         text primary key,
  name         text not null,
  description  text not null,
  category     text not null,
  sort_order   integer not null
);

-- How a server or tool was mapped to a capability, and why.
-- keyword: matched terms in registry/tool text (may contain false positives).
-- curated: reviewed by Stack Intelligence.
create table server_capabilities (
  server_name  text not null references servers(name) on delete cascade,
  capability   text not null references capabilities(slug) on delete cascade,
  method       text not null check (method in ('keyword', 'curated')),
  evidence     text not null,
  primary key (server_name, capability)
);
create index server_capabilities_capability_idx on server_capabilities (capability, server_name);

create table tool_capabilities (
  server_name  text not null,
  tool_name    text not null,
  capability   text not null references capabilities(slug) on delete cascade,
  method       text not null check (method in ('keyword', 'curated')),
  evidence     text not null,
  primary key (server_name, tool_name, capability),
  foreign key (server_name, tool_name) references tools(server_name, name) on delete cascade
);
create index tool_capabilities_capability_idx on tool_capabilities (capability);
