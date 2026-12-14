-- Search ignores the registry's "io.github." namespace scheme. It only records
-- that a publisher was verified through a GitHub account, and about half the
-- catalog carries it, so a search for "github" matched ~46k servers by name
-- alone. Names keep their full form everywhere else.

-- Rewrites `servers` once (stored generated columns); give it room on a small
-- or cold compute. `set local` ends with this migration's transaction.
set local statement_timeout = '10min';

drop index if exists servers_name_trgm_idx;

alter table servers
  drop column search,
  add column search_name text generated always as (regexp_replace(name, '^io\.github\.', '')) stored,
  add column search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', translate(regexp_replace(name, '^io\.github\.', ''), './-_', '    ')), 'A') ||
    setweight(to_tsvector('english', description), 'B')
  ) stored;

create index servers_search_idx on servers using gin (search);
create index servers_search_name_trgm_idx on servers using gin (search_name gin_trgm_ops);
