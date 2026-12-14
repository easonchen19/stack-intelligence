-- Release 01 growth surfaces: early-access / research-update signups,
-- publisher inquiries, and a privacy-aware funnel event log.
-- Contracts: EarlyAccessSignup, PublisherInquiry, GrowthEvent (packages/contracts).
-- None of these tables is ever read by public pages.

-- One row per email address. Interests from later signups are merged in.
create table signups (
  id               bigint generated always as identity primary key,
  email            text not null unique check (length(email) between 3 and 254 and email = lower(email) and email like '%_@_%'),
  role             text check (role in ('agent_builder', 'ai_engineer', 'founder', 'mcp_publisher', 'devrel', 'other')),
  use_case         text check (length(use_case) <= 500),
  interests        text[] not null default '{}' check (interests <@ array['research_updates', 'benchmarks', 'gateway_beta']),
  source_path      text check (length(source_path) <= 200),
  consent_version  text not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Submitted URLs are stored as text only. Nothing ever fetches them.
create table publisher_inquiries (
  id               bigint generated always as identity primary key,
  company          text not null check (length(company) between 1 and 120),
  email            text not null check (length(email) between 3 and 254 and email = lower(email)),
  server_url       text not null check (server_url like 'https://%' and length(server_url) <= 500),
  capabilities     text[] not null check (cardinality(capabilities) between 1 and 10),
  objective        text not null check (objective in ('independent_evaluation', 'capability_intelligence',
                     'adoption_insights', 'developer_distribution', 'private_evaluation', 'other')),
  message          text check (length(message) <= 2000),
  status           text not null default 'new' check (status in ('new', 'reviewing', 'replied', 'closed', 'spam')),
  consent_version  text not null,
  created_at       timestamptz not null default now()
);
create index publisher_inquiries_created_idx on publisher_inquiries (created_at desc);

-- Funnel events. No cookies, no raw addresses, no content: `anonymous_id` is a
-- salted hash of (day, address, user agent) that changes every UTC day, so a
-- visitor cannot be followed across days. Rows older than 395 days are deleted.
create table growth_events (
  id               bigint generated always as identity primary key,
  name             text not null check (name in ('research_viewed', 'benchmark_compared', 'intent_submitted',
                     'recommendation_generated', 'stack_customized', 'integration_started', 'integration_verified',
                     'first_execution_completed', 'workspace_returned', 'outcome_reported',
                     'publisher_inquiry_submitted', 'signup_submitted')),
  occurred_at      timestamptz not null default now(),
  anonymous_id     text not null check (anonymous_id ~ '^anon_[a-z0-9]{12,40}$'),
  -- Postgres regex repetition counts stop at 255, so length is checked separately.
  path             text not null check (path ~ '^/[^?#]*$' and char_length(path) <= 300),
  referrer_host    text check (length(referrer_host) <= 253),
  utm_source       text check (length(utm_source) <= 100),
  utm_medium       text check (length(utm_medium) <= 100),
  utm_campaign     text check (length(utm_campaign) <= 100),
  props            jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 2048)
);
create index growth_events_time_idx on growth_events (occurred_at);
create index growth_events_name_time_idx on growth_events (name, occurred_at);

-- Weekly funnel for the team (Neon SQL editor: select * from growth_funnel_weekly).
create view growth_funnel_weekly as
  select date_trunc('week', occurred_at) as week,
         name,
         count(*) as events,
         count(distinct anonymous_id) as visitor_days
    from growth_events
   group by 1, 2;
