-- =============================================================================
-- READONLY — Preview Wave A/B/C inventory (safe if objects are missing)
-- Target: livffvwtlwlyrfqetbwz only. NEVER run on Production.
-- Catalog SELECTs only. Missing tables/RPCs return false/null instead of aborting.
-- Do not apply this file as a migration.
-- After Wave C on Preview: rpc_record_image_4 is expected false;
-- rpc_record_image_5 and rpc_record_image_6 are the live image checkpoints.
-- =============================================================================

select
  current_user as db_role,
  current_database() as db_name,
  now() as observed_at;

-- Wave A
select
  'wave_a' as checkpoint,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'subscriptions'
      and column_name = 'stripe_grace_expires_at'
  ) as stripe_grace_column,
  to_regprocedure('public.expire_stripe_payment_graces()') is not null as rpc_expire_graces,
  to_regprocedure('public.record_generation(text,text,text,boolean)') is not null
    as rpc_record_generation_4,
  to_regclass('public.usage_media_months') is not null as usage_media_months,
  to_regprocedure('public.record_image_creation(text,text,text,boolean)') is not null
    as rpc_record_image_4,
  to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid)') is not null
    as rpc_record_image_5,
  to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid,uuid)') is not null
    as rpc_record_image_6,
  exists (
    select 1 from storage.buckets where id = 'creation-images'
  ) as bucket_creation_images;

-- Wave B
select
  'wave_b' as checkpoint,
  to_regclass('public.marketing_calendars') is not null as marketing_calendars,
  to_regclass('public.marketing_campaigns') is not null as marketing_campaigns,
  to_regclass('public.marketing_posts') is not null as marketing_posts,
  to_regclass('public.api_rate_windows') is not null as api_rate_windows,
  to_regclass('public.api_operation_locks') is not null as api_operation_locks,
  to_regclass('public.api_idempotency_keys') is not null as api_idempotency_keys,
  to_regclass('public.api_cost_events') is not null as api_cost_events,
  to_regprocedure('public.claim_rate_limit(text,integer,integer)') is not null
    as rpc_claim_rate_limit,
  to_regclass('public.api_ip_rate_windows') is not null as api_ip_rate_windows,
  to_regprocedure('public.claim_ip_rate_limit(text,text)') is not null
    as rpc_claim_ip_rate_limit;

select
  c.relname,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'marketing_calendars',
    'marketing_campaigns',
    'marketing_posts',
    'api_rate_windows',
    'api_operation_locks',
    'api_idempotency_keys',
    'api_cost_events',
    'api_ip_rate_windows',
    'creations',
    'organization_invitations'
  )
order by c.relname;

-- Wave C + Preview follow-ups
select
  'wave_c' as checkpoint,
  to_regclass('public.organizations') is not null as organizations,
  to_regclass('public.organization_members') is not null as organization_members,
  to_regclass('public.organization_invitations') is not null as organization_invitations,
  to_regclass('public.establishments') is not null as establishments,
  to_regprocedure('public.is_org_member(uuid)') is not null as rpc_is_org_member,
  to_regprocedure('public.record_generation(text,text,text,boolean,uuid)') is not null
    as rpc_record_generation_5,
  to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)') is not null
    as rpc_record_generation_6,
  to_regprocedure('public.org_billing_for_user(uuid)') is not null as rpc_org_billing_1arg,
  to_regprocedure('public.org_billing_for_user(uuid,uuid)') is not null as rpc_org_billing_2arg,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'organizations'
      and column_name = 'suspended_at'
  ) as organizations_suspended_at,
  to_regprocedure('public.org_set_suspended(uuid,boolean)') is not null
    as rpc_org_set_suspended;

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
  to_regclass('public.organization_invitations') is not null as invitations_table_present,
  case
    when to_regclass('public.organization_invitations') is null then null
    else has_column_privilege('authenticated', 'public.organization_invitations', 'token_hash', 'SELECT')
  end as auth_token_hash_select,
  case
    when to_regclass('public.organizations') is null then null
    else has_table_privilege('service_role', 'public.organizations', 'INSERT')
  end as sr_organizations_insert;
