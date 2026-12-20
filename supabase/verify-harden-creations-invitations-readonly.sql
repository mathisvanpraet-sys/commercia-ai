-- =============================================================================
-- READONLY — Preview creations SELECT + invitation token_hash inventory
-- Target: livffvwtlwlyrfqetbwz — catalog / privilege SELECTs only — no writes
-- NEVER run writes here. NEVER apply this file as a migration.
-- =============================================================================

select
  p.polname,
  pg_get_expr(p.polqual, p.polrelid) as using_expr
from pg_policy p
join pg_class c on c.oid = p.polrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'creations'
  and p.polname in ('creations_select', 'creations_delete');

select
  has_table_privilege('authenticated', 'public.creations', 'SELECT') as auth_creations_select,
  has_table_privilege('authenticated', 'public.creations', 'INSERT') as auth_creations_insert,
  has_table_privilege('anon', 'public.creations', 'SELECT') as anon_creations_select;

select
  has_table_privilege('authenticated', 'public.organization_invitations', 'SELECT') as auth_invitations_table_select,
  has_column_privilege('authenticated', 'public.organization_invitations', 'token_hash', 'SELECT') as auth_token_hash_select,
  has_column_privilege('authenticated', 'public.organization_invitations', 'email', 'SELECT') as auth_email_select,
  has_column_privilege('authenticated', 'public.organization_invitations', 'id', 'SELECT') as auth_id_select,
  has_table_privilege('anon', 'public.organization_invitations', 'SELECT') as anon_invitations_select,
  has_table_privilege('service_role', 'public.organization_invitations', 'SELECT') as sr_invitations_select;
