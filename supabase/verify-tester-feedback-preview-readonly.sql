-- =============================================================================
-- READ-ONLY — verify tester_feedback on Preview (livffvwtlwlyrfqetbwz)
-- NEVER run against Production (syptbvgoahwbhxqotmdr). No writes.
-- =============================================================================

-- 1) Table exists
select to_regclass('public.tester_feedback') is not null as tester_feedback_exists;

-- 2) RLS enabled + forced
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'tester_feedback';

-- 3) Grants (expect no anon/authenticated table grants)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'tester_feedback'
  and grantee in ('anon', 'authenticated', 'service_role', 'public')
order by grantee, privilege_type;

-- 4) Function exists + security definer
select
  p.proname,
  p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('submit_tester_feedback', 'list_own_tester_feedback');

-- 5) Function grants (expect authenticated EXECUTE; no anon)
select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in ('submit_tester_feedback', 'list_own_tester_feedback')
  and grantee in ('anon', 'authenticated', 'public')
order by routine_name, grantee, privilege_type;
