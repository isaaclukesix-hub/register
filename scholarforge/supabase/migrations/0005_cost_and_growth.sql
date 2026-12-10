-- Cost controls and privacy-preserving growth metrics.
-- Additive: new columns with defaults, new tables, one new function. The only
-- change to an existing column widens research_usage.cost_usd's precision so
-- sub-cent calls (activity understanding, page extraction) aren't rounded away.
--
-- No student data lives here: usage rows hold counts and cost per feature;
-- coverage rows record which research topics were searched; funnel rows are
-- daily counts per event and coarse traffic source, with no identifiers.

alter table public.research_usage add column if not exists kind text not null default 'research';
alter table public.research_usage add column if not exists calls integer not null default 0;
alter table public.research_usage alter column cost_usd type numeric(12, 6);
create index if not exists research_usage_kind_idx on public.research_usage (kind, created_at);

-- Research topics already searched (a university, state, field or theme for a
-- student stage and award year), keyed by a hash of the topic, so the same
-- topic is not paid for again while its results are fresh.
create table if not exists public.research_coverage (
  key text primary key,
  category text not null,
  label text not null,
  last_run_at timestamptz not null default now(),
  leads integer not null default 0,
  verified integer not null default 0,
  constraint research_coverage_key check (key ~ '^[0-9a-f]{32}$'),
  constraint research_coverage_label check (char_length(label) <= 200)
);
alter table public.research_coverage enable row level security;
-- No policies: only the service role can read or write coverage.
revoke all on public.research_coverage from anon, authenticated;

-- Daily aggregate funnel counts. Nothing that identifies a visitor.
create table if not exists public.funnel_daily (
  day date not null,
  event text not null,
  source text not null,
  count bigint not null default 0,
  primary key (day, event, source),
  constraint funnel_daily_event check (event ~ '^[a-z_]{2,40}$'),
  constraint funnel_daily_source check (source ~ '^[a-z_]{2,20}$')
);
alter table public.funnel_daily enable row level security;
revoke all on public.funnel_daily from anon, authenticated;

-- Atomic increment used by the server (service role only).
create or replace function public.increment_funnel(p_day date, p_event text, p_source text, p_n integer default 1)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.funnel_daily (day, event, source, count)
  values (p_day, p_event, p_source, greatest(1, least(p_n, 1000)))
  on conflict (day, event, source) do update set count = public.funnel_daily.count + excluded.count;
$$;
revoke execute on function public.increment_funnel(date, text, text, integer) from public, anon, authenticated;
grant execute on function public.increment_funnel(date, text, text, integer) to service_role;
