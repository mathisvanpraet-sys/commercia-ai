-- =============================================================================
-- Readonly checks for #4 low-lock + #9 compat paths — Production
-- Run after applying sync-plan-access-v2-lowlock.sql and/or
-- add-org-shared-quotas-compat-v1.sql (human GO only).
-- =============================================================================

-- After #4 low-lock (expect single validated constraint named creations_tool_check)
select
  'after_step4_lowlock' as checkpoint,
  conname,
  convalidated,
  pg_get_constraintdef(oid) as definition
from pg_constraint
where conname in ('creations_tool_check', 'creations_tool_check_v2')
order by conname;

-- Expect: calendrier + visuels present in definition; only creations_tool_check row;
-- convalidated = true

-- After #9 compat (expect BOTH 4-arg and 5-arg for generation + image)
select
  'after_step9_compat' as checkpoint,
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('record_generation', 'record_image_creation', 'org_billing_for_user')
order by p.proname, 2;

-- Expect rows:
--   org_billing_for_user | uuid
--   record_generation    | text, text, text, boolean
--   record_generation    | text, text, text, boolean, uuid
--   record_image_creation| text, text, text, boolean
--   record_image_creation| text, text, text, boolean, uuid

-- Wrapper body must delegate (mentions null::uuid or second call)
select
  'wrapper_delegates' as checkpoint,
  (
    select pg_get_functiondef('public.record_generation(text,text,text,boolean)'::regprocedure)
    like '%null::uuid%'
  ) as generation_4_delegates,
  (
    select pg_get_functiondef('public.record_image_creation(text,text,text,boolean)'::regprocedure)
    like '%null::uuid%'
  ) as image_4_delegates;
