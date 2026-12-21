-- =============================================================================
-- READONLY — Preview creations SELECT + invitation token_hash inventory
-- Target: livffvwtlwlyrfqetbwz — catalog / privilege SELECTs only — no writes
-- NEVER run writes here. NEVER apply this file as a migration.
-- Missing organization_invitations (Wave C not applied) returns null checks
-- instead of aborting the script.
-- Expected after harden-creations-select-owner-v1.sql:
--   creations RLS enabled + forced
--   creations_select / creations_delete owner-only (user_id = auth.uid())
--   using_expr does not mention is_org_member
-- Expected after harden-org-invitations-select-v1.sql:
--   authenticated cannot SELECT token_hash
--   authenticated can SELECT id / email
--   service_role can SELECT invitations
-- =============================================================================

select
  c.relname,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'creations';

select
  p.polname,
  pg_get_expr(p.polqual, p.polrelid) as using_expr,
  (
    pg_get_expr(p.polqual, p.polrelid) ilike '%user_id%'
    and pg_get_expr(p.polqual, p.polrelid) ilike '%auth.uid%'
    and pg_get_expr(p.polqual, p.polrelid) not ilike '%is_org_member%'
  ) as owner_only
from pg_policy p
join pg_class c on c.oid = p.polrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'creations'
  and p.polname in ('creations_select', 'creations_delete');

select
  has_table_privilege('authenticated', 'public.creations', 'SELECT') as auth_creations_select,
  has_table_privilege('authenticated', 'public.creations', 'INSERT') as auth_creations_insert,
  has_table_privilege('authenticated', 'public.creations', 'DELETE') as auth_creations_delete,
  has_table_privilege('anon', 'public.creations', 'SELECT') as anon_creations_select;

select
  to_regclass('public.organization_invitations') is not null as invitations_table_present,
  case
    when to_regclass('public.organization_invitations') is null then null
    else (
      select c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'organization_invitations'
    )
  end as invitations_rls_enabled,
  case
    when to_regclass('public.organization_invitations') is null then null
    else (
      select c.relforcerowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'organization_invitations'
    )
  end as invitations_rls_forced,
  case
    when to_regclass('public.organization_invitations') is null then null
    else has_table_privilege('authenticated', 'public.organization_invitations', 'SELECT')
  end as auth_invitations_table_select,
  case
    when to_regclass('public.organization_invitations') is null then null
    else has_column_privilege('authenticated', 'public.organization_invitations', 'token_hash', 'SELECT')
  end as auth_token_hash_select,
  case
    when to_regclass('public.organization_invitations') is null then null
    else has_column_privilege('authenticated', 'public.organization_invitations', 'email', 'SELECT')
  end as auth_email_select,
  case
    when to_regclass('public.organization_invitations') is null then null
    else has_column_privilege('authenticated', 'public.organization_invitations', 'id', 'SELECT')
  end as auth_id_select,
  case
    when to_regclass('public.organization_invitations') is null then null
    else has_table_privilege('anon', 'public.organization_invitations', 'SELECT')
  end as anon_invitations_select,
  case
    when to_regclass('public.organization_invitations') is null then null
    else has_table_privilege('service_role', 'public.organization_invitations', 'SELECT')
  end as sr_invitations_select;
