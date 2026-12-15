-- =============================================================================
-- READ-ONLY — verify Shopify tables on Preview (livffvwtlwlyrfqetbwz)
-- NEVER run against Production. No writes.
-- =============================================================================

select
  to_regclass('public.shopify_connections') is not null as shopify_connections_exists,
  to_regclass('public.shopify_change_log') is not null as shopify_change_log_exists;

select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('shopify_connections', 'shopify_change_log');

select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('shopify_connections', 'shopify_change_log')
order by table_name, grantee, privilege_type;
