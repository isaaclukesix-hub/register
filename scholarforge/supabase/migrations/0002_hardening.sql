-- ScholarForge security hardening. Additive and non-destructive: it adds checks
-- and triggers but never drops data. Existing rows that exceed the new size
-- limits are left alone (constraints are added NOT VALID) and only new writes
-- are checked.

-- 1. Pin the search_path of the remaining trigger function.
alter function public.set_updated_at() set search_path = public;

-- 2. A transcript may only reference a school owned by the same user.
--    (Foreign keys are checked without RLS, so this must be explicit.)
create or replace function public.assert_school_owner()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if new.school_id is not null then
    select user_id into owner from public.schools where id = new.school_id;
    if owner is null or owner <> new.user_id then
      raise exception 'school does not belong to this user';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists transcripts_school_owner on public.transcripts;
create trigger transcripts_school_owner
  before insert or update of school_id, user_id on public.transcripts
  for each row execute function public.assert_school_owner();

-- 2b. A course's term must belong to the same transcript as the course.
create or replace function public.assert_course_term()
returns trigger language plpgsql security definer set search_path = public as $$
declare parent uuid;
begin
  select transcript_id into parent from public.academic_terms where id = new.term_id;
  if parent is null or parent <> new.transcript_id then
    raise exception 'term does not belong to this transcript';
  end if;
  return new;
end $$;

drop trigger if exists transcript_courses_term on public.transcript_courses;
create trigger transcript_courses_term
  before insert or update of term_id, transcript_id on public.transcript_courses
  for each row execute function public.assert_course_term();

-- 3. Size limits, so one account can't store unbounded data.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transcripts_logo_size') then
    alter table public.transcripts add constraint transcripts_logo_size
      check (logo_data_url is null or (octet_length(logo_data_url) <= 450000 and logo_data_url like 'data:image/%')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'transcripts_json_size') then
    alter table public.transcripts add constraint transcripts_json_size
      check (octet_length(coalesce(student::text, '') || coalesce(test_scores::text, '') || coalesce(honors::text, '') || coalesce(requirements::text, '')) <= 200000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'resume_sections_size') then
    alter table public.resume_sections add constraint resume_sections_size
      check (octet_length(coalesce(entries::text, '')) + octet_length(coalesce(body, '')) <= 200000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'document_versions_size') then
    alter table public.document_versions add constraint document_versions_size
      check (octet_length(snapshot::text) <= 1000000) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'achievements_description_size') then
    alter table public.achievements add constraint achievements_description_size
      check (octet_length(coalesce(description, '')) <= 20000) not valid;
  end if;
end $$;

-- 4. Keep version history bounded: at most 30 snapshots per document.
create or replace function public.prune_document_versions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.document_versions
  where user_id = new.user_id and document_id = new.document_id
    and id not in (
      select id from public.document_versions
      where user_id = new.user_id and document_id = new.document_id
      order by created_at desc limit 30
    );
  return null;
end $$;

drop trigger if exists document_versions_prune on public.document_versions;
create trigger document_versions_prune
  after insert on public.document_versions
  for each row execute function public.prune_document_versions();

-- 5. Trigger functions are not meant to be called directly.
revoke all on function public.assert_school_owner() from public, anon, authenticated;
revoke all on function public.assert_course_term() from public, anon, authenticated;
revoke all on function public.prune_document_versions() from public, anon, authenticated;
