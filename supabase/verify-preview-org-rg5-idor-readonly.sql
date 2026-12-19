-- =============================================================================
-- READONLY verify — Preview livffvwtlwlyrfqetbwz only.
-- After applying proposal-preview-org-rg5-demo-and-idor-v1.sql (human SQL GO).
-- Never run on Production without a separate GO.
-- =============================================================================

select
  current_setting('request.jwt.claim.role', true) as jwt_role_hint,
  to_regprocedure('public.record_generation(text,text,text,boolean)') is not null
    as a2_rg4_present,
  to_regprocedure('public.record_generation(text,text,text,boolean,uuid)') is not null
    as rg5_present,
  (
    position(
      'demo generations must not use record_generation'
      in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
  ) as rg5_rejects_demo,
  (
    position(
      'coalesce(p_demo, true)'
      in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)
    ) = 0
  ) as rg5_no_demo_true_default,
  (
    position(
      'billing_user_id = p_user_id'
      in pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
    ) > 0
  ) as idor_allows_org_billing,
  (
    position(
      'raise exception ''forbidden'''
      in pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
    ) > 0
  ) as idor_still_forbids_strangers;

-- Grants inventory (expect authenticated EXECUTE; no anon/public)
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  r.rolname as grantee,
  has_function_privilege(r.oid, p.oid, 'EXECUTE') as can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join pg_roles r
where n.nspname = 'public'
  and p.proname = 'record_generation'
  and r.rolname in ('anon', 'authenticated', 'public', 'service_role')
order by args, grantee;
