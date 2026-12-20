-- =============================================================================
-- READONLY — Preview Wave B IP rate-window inventory
-- Target: livffvwtlwlyrfqetbwz — catalog SELECTs only — no writes
-- =============================================================================

select
  to_regclass('public.api_ip_rate_windows') is not null as ip_rate_table_present,
  to_regprocedure('public.claim_ip_rate_limit(text,text)') is not null as claim_ip_rpc_present,
  to_regprocedure('public.claim_rate_limit(text,integer,integer)') is not null as claim_user_rpc_present;

select
  has_table_privilege('authenticated', 'public.api_ip_rate_windows', 'SELECT') as auth_table_select,
  has_table_privilege('anon', 'public.api_ip_rate_windows', 'SELECT') as anon_table_select,
  has_function_privilege('authenticated', 'public.claim_ip_rate_limit(text,text)', 'EXECUTE') as auth_rpc_execute,
  has_function_privilege('anon', 'public.claim_ip_rate_limit(text,text)', 'EXECUTE') as anon_rpc_execute,
  has_function_privilege('service_role', 'public.claim_ip_rate_limit(text,text)', 'EXECUTE') as sr_rpc_execute;
