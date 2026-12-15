-- =============================================================================
-- READ-ONLY — verify Shopify tables on Preview (livffvwtlwlyrfqetbwz)
-- NEVER run against Production (syptbvgoahwbhxqotmdr). No writes.
-- =============================================================================

-- 0) Sanity: organizations prerequisite
select to_regclass('public.organizations') is not null as organizations_exists;

-- 1) Tables exist
select
  to_regclass('public.shopify_connections') is not null as shopify_connections_exists,
  to_regclass('public.shopify_change_log') is not null as shopify_change_log_exists;

-- 2) RLS enabled + forced
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('shopify_connections', 'shopify_change_log')
order by c.relname;

-- 3) Grants (expect service_role SELECT/INSERT/UPDATE/DELETE; no anon/authenticated)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('shopify_connections', 'shopify_change_log')
  and grantee in ('anon', 'authenticated', 'service_role', 'public')
order by table_name, grantee, privilege_type;

-- 4) Partial unique index on active connections
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'shopify_connections'
  and indexname = 'shopify_connections_org_shop_uidx';
