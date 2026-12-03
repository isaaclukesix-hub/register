-- ScholarForge schema
-- Every table that holds student data carries user_id and is protected by
-- Row Level Security so a signed-in user can only read and write their own rows.
-- Nothing is public by default. Sharing is not implemented, so no policy grants
-- cross-user access.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  preferred_name text,
  graduation_year text,
  school_name text,
  school_type text,
  primary_transcript_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create a profile row automatically for new accounts. Only the display name
-- supplied at sign-up is copied; no other metadata is stored.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- templates (reference data, readable by everyone, writable by no client)
-- ---------------------------------------------------------------------------
create table if not exists public.templates (
  id text primary key,
  name text not null,
  description text not null,
  ats_friendly boolean not null default false,
  created_at timestamptz not null default now()
);

insert into public.templates (id, name, description, ats_friendly) values
  ('academic-classic', 'Academic Classic', 'Garamond serif, centered header, and fine rules.', false),
  ('modern-scholar', 'Modern Scholar', 'Clean sans-serif layout with a single color accent.', false),
  ('executive', 'Executive', 'Strong section bands and confident hierarchy.', false),
  ('minimal', 'Minimal', 'Single column, standard headings, no decoration. ATS-friendly.', true),
  ('collegiate', 'Collegiate', 'Source Serif with underlined headings.', false),
  ('traditional', 'Traditional', 'Conventional registrar format with dense tables.', false)
on conflict (id) do update set name = excluded.name, description = excluded.description, ats_friendly = excluded.ats_friendly;

-- ---------------------------------------------------------------------------
-- schools
-- ---------------------------------------------------------------------------
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  type text not null default 'homeschool',
  address text,
  phone text,
  email text,
  ceeb_code text,
  administrator_name text,
  administrator_title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists schools_user_idx on public.schools (user_id);

-- ---------------------------------------------------------------------------
-- transcripts
-- ---------------------------------------------------------------------------
create table if not exists public.transcripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  school_id uuid references public.schools (id) on delete set null,
  title text not null default 'High School Transcript',
  status text not null default 'draft' check (status in ('draft', 'final')),
  issuer text not null default 'student_prepared'
    check (issuer in ('student_prepared', 'parent_administrator', 'school_issued')),
  -- Student details on the document. Optional fields are omitted when blank.
  student jsonb not null default '{}'::jsonb,
  grading_policy jsonb not null,
  appearance jsonb not null,
  visibility jsonb not null,
  test_scores jsonb not null default '[]'::jsonb,
  honors jsonb not null default '[]'::jsonb,
  requirements jsonb not null default '[]'::jsonb,
  signature_lines jsonb not null default '[]'::jsonb,
  logo_data_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists transcripts_user_idx on public.transcripts (user_id, updated_at desc);

-- Academic records: one row per grade level / term on a transcript.
create table if not exists public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  transcript_id uuid not null references public.transcripts (id) on delete cascade,
  kind text not null,
  label text not null,
  school_year text not null default '',
  position integer not null default 0
);
create index if not exists academic_terms_transcript_idx on public.academic_terms (transcript_id, position);

create table if not exists public.transcript_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  transcript_id uuid not null references public.transcripts (id) on delete cascade,
  term_id uuid not null references public.academic_terms (id) on delete cascade,
  name text not null default '',
  subject text not null default '',
  grade text not null default '',
  status text not null default 'completed',
  credits_attempted numeric(5, 2) not null default 0 check (credits_attempted >= 0),
  credits_earned numeric(5, 2) not null default 0 check (credits_earned >= 0),
  level text not null default 'standard',
  semester text not null default 'full_year',
  institution text,
  notes text,
  position integer not null default 0
);
create index if not exists transcript_courses_transcript_idx on public.transcript_courses (transcript_id, position);

-- ---------------------------------------------------------------------------
-- résumés
-- ---------------------------------------------------------------------------
create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Résumé',
  purpose text not null default 'general',
  contact jsonb not null default '{}'::jsonb,
  contact_visibility jsonb not null default '{}'::jsonb,
  appearance jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists resumes_user_idx on public.resumes (user_id, updated_at desc);

create table if not exists public.resume_sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid not null references public.resumes (id) on delete cascade,
  type text not null,
  title text not null,
  visible boolean not null default true,
  body text,
  entries jsonb not null default '[]'::jsonb,
  position integer not null default 0
);
create index if not exists resume_sections_resume_idx on public.resume_sections (resume_id, position);

-- ---------------------------------------------------------------------------
-- achievement profile
-- ---------------------------------------------------------------------------
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '',
  category text not null,
  organization text,
  position text,
  start_date text,
  end_date text,
  is_current boolean not null default false,
  hours_per_week numeric(6, 2),
  weeks_per_year numeric(6, 2),
  total_hours numeric(8, 2),
  description text,
  bullets jsonb not null default '[]'::jsonb,
  link text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists achievements_user_idx on public.achievements (user_id, category);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  due_date date,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists goals_user_idx on public.goals (user_id);

-- ---------------------------------------------------------------------------
-- document versions and activity
-- ---------------------------------------------------------------------------
create table if not exists public.document_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid not null,
  document_type text not null check (document_type in ('transcript', 'resume')),
  label text not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists document_versions_doc_idx on public.document_versions (user_id, document_id, created_at desc);

create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  message text not null,
  href text,
  created_at timestamptz not null default now()
);
create index if not exists activity_log_user_idx on public.activity_log (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles', 'schools', 'transcripts', 'resumes', 'achievements'] loop
    execute format('drop trigger if exists %I_updated_at on public.%I', t, t);
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.templates enable row level security;

drop policy if exists "profiles: owner select" on public.profiles;
drop policy if exists "profiles: owner insert" on public.profiles;
drop policy if exists "profiles: owner update" on public.profiles;
drop policy if exists "profiles: owner delete" on public.profiles;
create policy "profiles: owner select" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles: owner insert" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "profiles: owner update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles: owner delete" on public.profiles for delete to authenticated using (id = auth.uid());

drop policy if exists "templates: read" on public.templates;
create policy "templates: read" on public.templates for select to anon, authenticated using (true);

do $$
declare t text;
begin
  foreach t in array array[
    'schools', 'transcripts', 'academic_terms', 'transcript_courses', 'resumes',
    'resume_sections', 'achievements', 'goals', 'document_versions', 'activity_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: owner all" on public.%I', t, t);
    execute format(
      'create policy "%s: owner all" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t, t
    );
  end loop;
end $$;

-- Child rows must belong to a parent the same user owns.
create or replace function public.assert_same_owner()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if tg_table_name in ('academic_terms', 'transcript_courses') then
    select user_id into owner from public.transcripts where id = new.transcript_id;
  elsif tg_table_name = 'resume_sections' then
    select user_id into owner from public.resumes where id = new.resume_id;
  end if;
  if owner is null or owner <> new.user_id then
    raise exception 'parent document does not belong to this user';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['academic_terms', 'transcript_courses', 'resume_sections'] loop
    execute format('drop trigger if exists %I_owner on public.%I', t, t);
    execute format('create trigger %I_owner before insert or update on public.%I for each row execute function public.assert_same_owner()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Account deletion: removes the auth user, which cascades to every table above.
-- Callable only by the signed-in user, and only for themselves.
-- ---------------------------------------------------------------------------
create or replace function public.delete_own_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
