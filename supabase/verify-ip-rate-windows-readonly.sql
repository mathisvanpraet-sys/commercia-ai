-- =============================================================================
-- READONLY — Preview Wave B IP + authenticated guard inventory
-- Target: livffvwtlwlyrfqetbwz — catalog SELECTs only — no writes
-- NEVER run writes here. NEVER apply this file as a migration.
-- Missing tables or RPCs return null privilege checks instead of aborting.
-- Expected after add-api-request-guards.sql:
--   api_rate_windows / locks / idempotency / cost_events RLS enabled + forced
--   authenticated EXECUTE on claim_rate_limit
--   anon no EXECUTE on claim_rate_limit
-- Expected after add-ip-rate-windows-v1.sql:
--   api_ip_rate_windows RLS enabled + forced
--   authenticated / anon cannot SELECT the IP table
--   authenticated / anon cannot EXECUTE claim_ip_rate_limit
--   service_role can EXECUTE claim_ip_rate_limit
-- =============================================================================

select
  to_regclass('public.api_ip_rate_windows') is not null as ip_rate_table_present,
  to_regprocedure('public.claim_ip_rate_limit(text,text)') is not null as claim_ip_rpc_present,
  to_regprocedure('public.claim_rate_limit(text,integer,integer)') is not null as claim_user_rpc_present,
  to_regclass('public.api_rate_windows') is not null as user_rate_table_present;

select
  c.relname,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'api_ip_rate_windows',
    'api_rate_windows',
    'api_operation_locks',
    'api_idempotency_keys',
    'api_cost_events'
  );

select
  case
    when to_regclass('public.api_ip_rate_windows') is null then null
    else has_table_privilege('authenticated', 'public.api_ip_rate_windows', 'SELECT')
  end as auth_ip_table_select,
  case
    when to_regclass('public.api_ip_rate_windows') is null then null
    else has_table_privilege('anon', 'public.api_ip_rate_windows', 'SELECT')
  end as anon_ip_table_select,
  case
    when to_regclass('public.api_ip_rate_windows') is null then null
    else has_table_privilege('service_role', 'public.api_ip_rate_windows', 'SELECT')
  end as sr_ip_table_select,
  case
    when to_regclass('public.api_rate_windows') is null then null
    else has_table_privilege('authenticated', 'public.api_rate_windows', 'SELECT')
  end as auth_user_rate_table_select,
  case
    when to_regclass('public.api_rate_windows') is null then null
    else has_table_privilege('anon', 'public.api_rate_windows', 'SELECT')
  end as anon_user_rate_table_select,
  case
    when to_regprocedure('public.claim_ip_rate_limit(text,text)') is null then null
    else has_function_privilege('authenticated', 'public.claim_ip_rate_limit(text,text)', 'EXECUTE')
  end as auth_ip_rpc_execute,
  case
    when to_regprocedure('public.claim_ip_rate_limit(text,text)') is null then null
    else has_function_privilege('anon', 'public.claim_ip_rate_limit(text,text)', 'EXECUTE')
  end as anon_ip_rpc_execute,
  case
    when to_regprocedure('public.claim_ip_rate_limit(text,text)') is null then null
    else has_function_privilege('service_role', 'public.claim_ip_rate_limit(text,text)', 'EXECUTE')
  end as sr_ip_rpc_execute,
  case
    when to_regprocedure('public.claim_rate_limit(text,integer,integer)') is null then null
    else has_function_privilege('authenticated', 'public.claim_rate_limit(text,integer,integer)', 'EXECUTE')
  end as auth_user_rpc_execute,
  case
    when to_regprocedure('public.claim_rate_limit(text,integer,integer)') is null then null
    else has_function_privilege('anon', 'public.claim_rate_limit(text,integer,integer)', 'EXECUTE')
  end as anon_user_rpc_execute,
  case
    when to_regprocedure('public.api_ip_rate_policy(text)') is null then null
    else has_function_privilege('authenticated', 'public.api_ip_rate_policy(text)', 'EXECUTE')
  end as auth_ip_policy_execute,
  case
    when to_regprocedure('public.api_ip_rate_policy(text)') is null then null
    else has_function_privilege('anon', 'public.api_ip_rate_policy(text)', 'EXECUTE')
  end as anon_ip_policy_execute;
