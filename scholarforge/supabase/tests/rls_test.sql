-- RLS and integrity tests. Run against a database with supabase_shim.sql and
-- both migrations applied (see supabase/tests/run.sh). Fails on the first error.
\set ON_ERROR_STOP on
\set a '''aaaaaaaa-0000-0000-0000-000000000001'''
\set b '''bbbbbbbb-0000-0000-0000-000000000002'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:a, 'a@example.test', '{"full_name":"Student A"}'), (:b, 'b@example.test', '{}');

create or replace function pg_temp.expect_error(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'PASS %: rejected (%)', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL %: statement was allowed', label;
end $$;
create or replace function pg_temp.expect(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'FAIL %', label; end if;
  raise notice 'PASS %', label;
end $$;

-- Profile created automatically by the auth trigger.
select pg_temp.expect((select full_name from public.profiles where id = :a) = 'Student A', 'profile auto-created');

-- ---------- act as A ----------
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
insert into public.schools (id, user_id, name) values ('a0000000-0000-0000-0000-00000000005c', :a, 'A School');
insert into public.transcripts (id, user_id, school_id, grading_policy, appearance, visibility)
  values ('a0000000-0000-0000-0000-0000000000a1', :a, 'a0000000-0000-0000-0000-00000000005c', '{}', '{}', '{}');
insert into public.academic_terms (id, user_id, transcript_id, kind, label)
  values ('a0000000-0000-0000-0000-0000000000f1', :a, 'a0000000-0000-0000-0000-0000000000a1', 'grade_9', 'Ninth grade');
insert into public.transcript_courses (user_id, transcript_id, term_id, name, grade)
  values (:a, 'a0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-0000000000f1', 'Biology', 'A');
select pg_temp.expect((select count(*) from public.transcripts) = 1, 'owner can read own transcript');
select pg_temp.expect_error($$insert into public.transcripts (user_id, grading_policy, appearance, visibility)
  values ('bbbbbbbb-0000-0000-0000-000000000002', '{}', '{}', '{}')$$, 'cannot create rows for another user');

-- ---------- act as B ----------
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select pg_temp.expect((select count(*) from public.transcripts) = 0, 'other user cannot read transcripts');
select pg_temp.expect((select count(*) from public.transcript_courses) = 0, 'other user cannot read courses');
select pg_temp.expect((select count(*) from public.schools) = 0, 'other user cannot read schools');
select pg_temp.expect((select count(*) from public.profiles) = 1, 'other user sees only own profile');
with u as (update public.transcripts set title = 'hacked' returning 1) select pg_temp.expect((select count(*) from u) = 0, 'other user cannot update');
with d as (delete from public.transcript_courses returning 1) select pg_temp.expect((select count(*) from d) = 0, 'other user cannot delete');
select pg_temp.expect_error($$insert into public.academic_terms (user_id, transcript_id, kind, label)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-0000000000a1', 'grade_9', 'x')$$, 'cannot attach a term to another user''s transcript');
insert into public.transcripts (id, user_id, grading_policy, appearance, visibility)
  values ('b0000000-0000-0000-0000-0000000000b1', :b, '{}', '{}', '{}');
select pg_temp.expect_error($$update public.transcripts set school_id = 'a0000000-0000-0000-0000-00000000005c'
  where id = 'b0000000-0000-0000-0000-0000000000b1'$$, 'cannot link another user''s school');
select pg_temp.expect_error($$insert into public.transcript_courses (user_id, transcript_id, term_id, name)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-0000000000b1', 'a0000000-0000-0000-0000-0000000000f1', 'x')$$, 'cannot use another user''s term');
select pg_temp.expect_error($$update public.transcripts set logo_data_url = 'https://example.com/x.png'
  where id = 'b0000000-0000-0000-0000-0000000000b1'$$, 'logo must be an inline image');
select pg_temp.expect_error($$update public.transcripts set logo_data_url = 'data:image/png;base64,' || repeat('A', 500000)
  where id = 'b0000000-0000-0000-0000-0000000000b1'$$, 'logo size limit');

-- Version history is capped at 30 per document.
insert into public.document_versions (user_id, document_id, document_type, label, snapshot, created_at)
  select :b, 'b0000000-0000-0000-0000-0000000000b1', 'transcript', 'v' || g, '{}', now() + g * interval '1 second'
  from generate_series(1, 35) g;
select pg_temp.expect((select count(*) from public.document_versions) = 30, 'versions pruned to 30');

-- Discovery data is private to its owner.
insert into public.student_discovery (user_id, data) values (:b, '{"profile":{}}');
select pg_temp.expect_error($$insert into public.student_discovery (user_id, data) values ('aaaaaaaa-0000-0000-0000-000000000001', '{}')$$, 'cannot write discovery data for another user');
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select pg_temp.expect((select count(*) from public.student_discovery) = 0, 'other user cannot read discovery data');
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);

-- Research catalog: readable, never writable by users; usage is server-only.
reset role;
insert into public.scholarship_catalog (id, record, status, official_url_key) values ('wr-test', '{"name":"Fictional"}', 'open_verified', 'example.org/x');
set role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select pg_temp.expect((select count(*) from public.scholarship_catalog) = 1, 'users can read the research catalog');
select pg_temp.expect_error($$insert into public.scholarship_catalog (id, record, status, official_url_key) values ('wr-x', '{}', 'open_verified', 'k')$$, 'users cannot add catalog records');
select pg_temp.expect_error($$update public.scholarship_catalog set status = 'closed' where id = 'wr-test'$$, 'users cannot change catalog records');
select pg_temp.expect_error($$delete from public.scholarship_catalog where id = 'wr-test'$$, 'users cannot delete catalog records');
select pg_temp.expect_error($$select count(*) from public.research_usage$$, 'users cannot read research usage');
select pg_temp.expect_error($$insert into public.research_usage (mode) values ('standard')$$, 'users cannot write research usage');
select pg_temp.expect_error($$select count(*) from public.research_coverage$$, 'users cannot read research coverage');
select pg_temp.expect_error($$select count(*) from public.funnel_daily$$, 'users cannot read funnel counts');
select pg_temp.expect_error($$insert into public.funnel_daily (day, event, source, count) values (current_date, 'visit', 'direct', 999)$$, 'users cannot write funnel counts');
select pg_temp.expect_error($$select public.increment_funnel(current_date, 'visit', 'direct', 1)$$, 'users cannot call increment_funnel');

-- ---------- anonymous ----------
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.expect((select count(*) from public.transcripts) = 0, 'anon cannot read transcripts');
select pg_temp.expect((select count(*) from public.profiles) = 0, 'anon cannot read profiles');
select pg_temp.expect_error($$select count(*) from public.student_discovery$$, 'anon has no access to discovery data');
select pg_temp.expect((select count(*) from public.templates) = 6, 'anon can read templates');
select pg_temp.expect((select count(*) from public.scholarship_catalog) = 1, 'anon can read the research catalog');
select pg_temp.expect_error($$insert into public.scholarship_catalog (id, record, status, official_url_key) values ('wr-y', '{}', 'open_verified', 'k')$$, 'anon cannot add catalog records');
select pg_temp.expect_error($$select count(*) from public.research_usage$$, 'anon cannot read research usage');
select pg_temp.expect_error($$select count(*) from public.research_coverage$$, 'anon cannot read research coverage');
select pg_temp.expect_error($$select count(*) from public.funnel_daily$$, 'anon cannot read funnel counts');
select pg_temp.expect_error($$select public.increment_funnel(current_date, 'visit', 'direct', 1)$$, 'anon cannot call increment_funnel');
select pg_temp.expect_error($$select public.delete_own_account()$$, 'anon cannot call delete_own_account');

-- ---------- account deletion ----------
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.delete_own_account();
reset role;
select pg_temp.expect((select count(*) from auth.users where id = :a) = 0, 'account deleted');
select pg_temp.expect((select count(*) from public.transcripts where user_id = :a) = 0
  and (select count(*) from public.transcript_courses where user_id = :a) = 0
  and (select count(*) from public.schools where user_id = :a) = 0, 'deletion cascades to all records');
select pg_temp.expect((select count(*) from public.transcripts where user_id = :b) = 1, 'other users unaffected');
-- ---------- server (service role) ----------
reset role;
set role service_role;
select public.increment_funnel(current_date, 'visit', 'instagram', 1);
select public.increment_funnel(current_date, 'visit', 'instagram', 1);
reset role;
select pg_temp.expect((select count from public.funnel_daily where event = 'visit' and source = 'instagram') = 2, 'service role increments funnel counts atomically');
select pg_temp.expect((select count(*) from information_schema.columns where table_name = 'funnel_daily' and column_name in ('ip', 'user_id', 'session_id', 'url')) = 0, 'funnel counts hold no identifiers');
insert into public.research_usage (mode, kind, calls, cost_usd) values ('assistant', 'assistant', 1, 0.000412);
select pg_temp.expect((select cost_usd from public.research_usage where kind = 'assistant') = 0.000412, 'sub-cent costs are kept');
\echo ALL RLS TESTS PASSED
