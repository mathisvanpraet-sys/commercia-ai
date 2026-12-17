-- =============================================================================
-- READONLY — Preview creations grants / RLS inventory
-- Target: livffvwtlwlyrfqetbwz — safe SELECT / catalog only — no writes
-- =============================================================================

-- 1) Table privileges for key roles
select
  has_table_privilege('service_role', 'public.creations', 'SELECT') as sr_select,
  has_table_privilege('service_role', 'public.creations', 'INSERT') as sr_insert,
  has_table_privilege('service_role', 'public.creations', 'UPDATE') as sr_update,
  has_table_privilege('service_role', 'public.creations', 'DELETE') as sr_delete,
  has_table_privilege('authenticated', 'public.creations', 'SELECT') as auth_select,
  has_table_privilege('authenticated', 'public.creations', 'INSERT') as auth_insert,
  has_table_privilege('authenticated', 'public.creations', 'DELETE') as auth_delete,
  has_table_privilege('anon', 'public.creations', 'SELECT') as anon_select,
  has_table_privilege('anon', 'public.creations', 'INSERT') as anon_insert;

-- 2) RLS enabled / forced
select
  c.relname,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'creations';

-- 3) Policies on creations (expect select+delete for authenticated; no insert policy)
select
  pol.polname,
  pol.polcmd as command, -- r=SELECT, a=INSERT, w=UPDATE, d=DELETE, *=ALL
  pg_get_expr(pol.polqual, pol.polrelid) as using_expr,
  pg_get_expr(pol.polwithcheck, pol.polrelid) as with_check_expr
from pg_policy pol
join pg_class c on c.oid = pol.polrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'creations'
order by pol.polname;

-- 4) Confirm record_generation still exists (live debit path) — inventory only
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('record_generation', 'record_admin_generation', 'record_demo_creation')
order by 1, 2;
