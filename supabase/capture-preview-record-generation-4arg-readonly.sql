-- READONLY capture of the live Preview 4-arg record_generation body.
-- Target: livffvwtlwlyrfqetbwz.supabase.co — NEVER Production.
-- Run BEFORE applying fix-preview-record-generation-4arg-org-billing-v1.sql.
-- Save the result; rollback must restore this exact definition.

select
  md5(pg_get_functiondef('public.record_generation(text,text,text,boolean)'::regprocedure)) as rg4_md5,
  pg_get_functiondef('public.record_generation(text,text,text,boolean)'::regprocedure) as rg4_def,
  position('org_billing_for_user' in pg_get_functiondef('public.record_generation(text,text,text,boolean)'::regprocedure)) > 0 as rg4_calls_org_billing,
  position('where user_id = uid' in pg_get_functiondef('public.record_generation(text,text,text,boolean)'::regprocedure)) > 0 as rg4_personal_usage;
