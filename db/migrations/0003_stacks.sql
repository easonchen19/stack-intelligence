-- Saved stacks (Stack Builder) and fixed-window rate limits.
-- A stack's manifest is always computed on the server from the catalog; the
-- builder query lets its owner reopen it in the builder. Edit rights come from
-- an unguessable edit token; only its SHA-256 hash is stored.

create table stacks (
  id               text primary key check (id ~ '^stk_[a-z0-9]{8,40}$'),
  revision         integer not null check (revision > 0),
  name             text not null check (length(name) between 1 and 120),
  manifest         jsonb not null,
  builder_query    text not null check (length(builder_query) <= 4000),
  edit_token_hash  text not null check (edit_token_hash ~ '^[a-f0-9]{64}$'),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Every saved change is a new revision; old revisions are kept.
create table stack_revisions (
  stack_id    text not null references stacks(id) on delete cascade,
  revision    integer not null,
  manifest    jsonb not null,
  created_at  timestamptz not null default now(),
  primary key (stack_id, revision)
);

-- Keys are salted hashes of client addresses, never raw IPs. Rows older than
-- a day are deleted opportunistically by the limiter.
create table rate_limits (
  bucket        text not null,
  key_hash      text not null,
  window_start  timestamptz not null,
  count         integer not null,
  primary key (bucket, key_hash, window_start)
);
create index rate_limits_window_idx on rate_limits (window_start);
