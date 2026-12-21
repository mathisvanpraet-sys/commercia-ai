-- =============================================================================
-- FIX — Grant service_role SELECT on usage tables (Preview ONLY)
-- Target: livffvwtlwlyrfqetbwz.supabase.co — NEVER Production (syptbvgoahwbhxqotmdr)
-- =============================================================================
-- Problem: /api/account shows used=0 for Business org members while
-- record_generation correctly debits the shared pool (generate response used/remaining OK).
--
-- Root cause: loadSharedOrgBilling() reads usage_months / usage_media_months as
-- service_role. schema.sql revoked client roles and never granted SELECT to
-- service_role on those tables → empty read → used coerced to 0.
--
-- Minimal fix: SELECT only. Debits stay on SECURITY DEFINER record_generation*.
-- No INSERT/UPDATE/DELETE. No RLS change. No anon/authenticated privilege expansion.
-- Safe to re-run.
-- =============================================================================

grant select on table public.usage_months to service_role;
grant select on table public.usage_media_months to service_role;

-- Readonly verify (expect um_select=true, umm_select=true, um_insert=false):
-- select
--   has_table_privilege('service_role', 'public.usage_months', 'SELECT') as um_select,
--   has_table_privilege('service_role', 'public.usage_media_months', 'SELECT') as umm_select,
--   has_table_privilege('service_role', 'public.usage_months', 'INSERT') as um_insert;
