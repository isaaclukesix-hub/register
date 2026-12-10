-- Scholarship discovery state: profile, saved scholarships, applications,
-- recommendation feedback and curated records. One private row per user.
-- Additive only: no existing table or column is changed.

create table if not exists public.student_discovery (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint student_discovery_size check (octet_length(data::text) <= 2000000)
);

alter table public.student_discovery enable row level security;

drop policy if exists "Owners manage their discovery data" on public.student_discovery;
create policy "Owners manage their discovery data" on public.student_discovery
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.student_discovery from anon;
