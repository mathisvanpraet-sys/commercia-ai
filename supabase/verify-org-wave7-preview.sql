-- =============================================================================
-- Wave 7 — non-destructive Preview verification (READ-ONLY + structure checks)
-- Target ONLY: livffvwtlwlyrfqetbwz.supabase.co
-- NEVER run on Production.
-- Does NOT insert/update/delete user data.
-- =============================================================================

-- 1) Core objects
select
  to_regclass('public.organizations') is not null as organizations_ok,
  to_regclass('public.organization_members') is not null as members_ok,
  to_regclass('public.organization_invitations') is not null as invitations_ok,
  to_regclass('public.establishments') is not null as establishments_ok,
  to_regclass('public.org_campaigns') is not null as campaigns_ok,
  to_regclass('public.org_campaign_contents') is not null as campaign_contents_ok;

-- 2) Function signatures expected by Next.js (PostgREST named args)
select
  to_regprocedure('public.org_billing_for_user(uuid)') is not null as org_billing_ok,
  to_regprocedure('public.record_generation(text, text, text, boolean, uuid)') is not null
    as record_generation_5arg_ok,
  to_regprocedure('public.record_image_creation(text, text, text, boolean, uuid)') is not null
    as record_image_5arg_ok,
  to_regprocedure('public.record_video_creation(text, text, text, boolean, uuid)') is not null
    as record_video_5arg_ok,
  -- Old 4-arg overloads MUST be gone (replaced by defaulted 5-arg)
  to_regprocedure('public.record_generation(text, text, text, boolean)') is null
    as record_generation_4arg_removed,
  to_regprocedure('public.record_image_creation(text, text, text, boolean)') is null
    as record_image_4arg_removed;

-- 3) Argument names / defaults (must match p_tool, p_title, p_content, p_demo, p_establishment_id)
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as identity_args,
  pg_get_function_arguments(p.oid) as full_args
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'org_billing_for_user',
    'record_generation',
    'record_image_creation',
    'record_video_creation',
    'is_org_member',
    'org_member_role'
  )
order by p.proname, identity_args;

-- 4) Grants: authenticated execute; anon/public revoked
select
  p.proname,
  r.rolname as grantee,
  has_function_privilege(r.oid, p.oid, 'EXECUTE') as can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join (select oid, rolname from pg_roles where rolname in ('anon', 'authenticated', 'public')) r
where n.nspname = 'public'
  and p.proname in ('record_generation', 'record_image_creation', 'org_billing_for_user')
order by p.proname, r.rolname;

-- 5) RLS enabled + forced on org tables
select
  c.relname,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'organizations',
    'organization_members',
    'organization_invitations',
    'establishments',
    'org_campaigns',
    'org_campaign_contents',
    'creations'
  )
order by c.relname;

-- 6) Policies present (names)
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in (
    'organizations',
    'organization_members',
    'organization_invitations',
    'establishments',
    'org_campaigns',
    'org_campaign_contents',
    'creations'
  )
order by tablename, policyname;

-- 7) creations columns for org scope
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'creations'
  and column_name in ('organization_id', 'establishment_id', 'user_id', 'tool')
order by column_name;

-- 8) Table privileges for authenticated (expect SELECT only on org tables; no INSERT/UPDATE/DELETE)
select
  table_name,
  privilege_type
from information_schema.role_table_grants
where grantee = 'authenticated'
  and table_schema = 'public'
  and table_name in (
    'organizations',
    'organization_members',
    'organization_invitations',
    'establishments',
    'org_campaigns',
    'org_campaign_contents'
  )
order by table_name, privilege_type;

-- 9) Source snippet check: shared billing + FOR UPDATE present in record_generation
select
  (position('org_billing_for_user' in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)) > 0)
    as uses_org_billing,
  (position('for update' in lower(pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure))) > 0)
    as uses_for_update,
  (position('billing_user_id' in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)) > 0)
    as mentions_billing_user,
  (position('org role cannot generate' in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)) > 0)
    as blocks_viewer_role;

select
  (position('org_billing_for_user' in pg_get_functiondef('public.record_image_creation(text,text,text,boolean,uuid)'::regprocedure)) > 0)
    as image_uses_org_billing,
  (position('for update' in lower(pg_get_functiondef('public.record_image_creation(text,text,text,boolean,uuid)'::regprocedure))) > 0)
    as image_uses_for_update;

-- Done. Interpreting results: all *_ok / *_removed / uses_* should be true.
