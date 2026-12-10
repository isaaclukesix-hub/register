-- Live scholarship research: a shared catalog of facts verified against
-- official pages, and per-session usage counters for spending limits.
-- Additive only: no existing table or column is changed.
--
-- No student data lives here. The catalog holds program facts and provenance;
-- research_usage holds counts and estimated cost, with no profile or user id.

create table if not exists public.scholarship_catalog (
  id text primary key,
  record jsonb not null,
  status text not null,
  official_url_key text not null,
  deadline date,
  checked_at timestamptz,
  reviewed boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint scholarship_catalog_size check (octet_length(record::text) <= 60000),
  constraint scholarship_catalog_status check (status in ('open_verified', 'upcoming_verified', 'deadline_unconfirmed', 'needs_info', 'closed', 'unverified', 'curated'))
);
create index if not exists scholarship_catalog_url_idx on public.scholarship_catalog (official_url_key);
create index if not exists scholarship_catalog_checked_idx on public.scholarship_catalog (checked_at);

alter table public.scholarship_catalog enable row level security;

-- Program facts are public information. Anyone may read; only the server's
-- service role (which bypasses RLS) writes.
drop policy if exists "Catalog is readable" on public.scholarship_catalog;
create policy "Catalog is readable" on public.scholarship_catalog
  for select to anon, authenticated
  using (true);
revoke insert, update, delete on public.scholarship_catalog from anon, authenticated;

create table if not exists public.research_usage (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  mode text not null,
  founder boolean not null default false,
  searches integer not null default 0,
  fetches integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cost_usd numeric(10, 4) not null default 0,
  stopped text,
  verified integer not null default 0
);
create index if not exists research_usage_created_idx on public.research_usage (created_at);

alter table public.research_usage enable row level security;
-- No policies: only the service role can read or write usage.
revoke all on public.research_usage from anon, authenticated;
