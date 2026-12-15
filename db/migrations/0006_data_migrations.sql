-- One-off data moves between databases, recorded so each runs exactly once.
-- First use: copying visitor data (signups, publisher inquiries, saved stacks,
-- funnel events) from the original Neon database into Supabase on the first
-- production build that targets Supabase (scripts/catalog/copy-visitor-data.ts).
create table data_migrations (
  name          text primary key check (name ~ '^[a-z0-9_]{3,80}$'),
  completed_at  timestamptz not null default now(),
  detail        jsonb not null default '{}'::jsonb
);
