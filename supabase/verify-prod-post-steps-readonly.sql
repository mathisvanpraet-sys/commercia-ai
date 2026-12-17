-- =============================================================================
-- Production POST-STEP checks — READONLY ONLY
-- Target: syptbvgoahwbhxqotmdr
-- Run the SECTION matching the migration just applied. Do not run later
-- sections early (they will fail / show false until that step is done).
-- No DDL / DML.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- STEP 1 — after add-stripe-payment-grace.sql
-- EXPECT: all true
-- -----------------------------------------------------------------------------
select
  'step1_grace' as checkpoint,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'subscriptions'
      and column_name = 'stripe_grace_expires_at'
  ) as stripe_grace_column,
  to_regprocedure('public.expire_stripe_payment_graces()') is not null as rpc_expire_graces,
  to_regprocedure('public.mark_stripe_past_due(uuid, text, text, text)') is not null
    as rpc_mark_past_due,
  (
    select pg_get_functiondef('public.mark_stripe_past_due(uuid,text,text,text)'::regprocedure)
    like '%stripe_grace_expires_at%'
  ) as mark_past_due_has_grace,
  to_regprocedure('public.apply_stripe_cancellation(uuid, text)') is not null
    as rpc_apply_cancellation,
  to_regprocedure('public.apply_stripe_subscription(uuid, text, text, text, text, text)') is not null
    as rpc_apply_subscription;

-- -----------------------------------------------------------------------------
-- STEP 2 — after harden-stripe-grace-entitlements.sql
-- EXPECT: record_generation(4) mentions grace + fail-closed paused/canceled/incomplete_expired
-- -----------------------------------------------------------------------------
select
  'step2_harden_grace' as checkpoint,
  to_regprocedure('public.record_generation(text, text, text, boolean)') is not null
    as rpc_record_generation_4,
  (
    select pg_get_functiondef('public.record_generation(text, text, text, boolean)'::regprocedure)
    like '%stripe_grace_expires_at%'
  ) as record_generation_mentions_grace,
  (
    select pg_get_functiondef('public.record_generation(text, text, text, boolean)'::regprocedure)
    like '%paused%'
  ) as record_generation_mentions_paused,
  (
    select pg_get_functiondef('public.record_generation(text, text, text, boolean)'::regprocedure)
    like '%canceled%'
  ) as record_generation_mentions_canceled,
  (
    select pg_get_functiondef('public.record_generation(text, text, text, boolean)'::regprocedure)
    like '%incomplete_expired%'
  ) as record_generation_mentions_incomplete_expired;

-- -----------------------------------------------------------------------------
-- STEP 3 — after harden-stripe-paused-entitlements-v1.sql
-- EXPECT: effective_subscription_plan present; mentions paused
-- -----------------------------------------------------------------------------
select
  'step3_paused' as checkpoint,
  to_regprocedure('public.effective_subscription_plan(uuid)') is not null
    as rpc_effective_plan,
  (
    select pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
    like '%paused%'
  ) as effective_plan_mentions_paused,
  (
    select pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
    like '%canceled%'
  ) as effective_plan_mentions_canceled,
  (
    select pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
    like '%incomplete_expired%'
  ) as effective_plan_mentions_incomplete_expired,
  to_regprocedure('public.audit_stripe_subscription_row(uuid)') is not null
    as rpc_audit_subscription_row;

-- -----------------------------------------------------------------------------
-- STEP 4 — after sync-plan-access-v2.sql
-- EXPECT: usage_media_months + media limits + tool check with calendrier/visuels
-- STOP if creations writes fail mid-apply (DROP/ADD CHECK briefly locks)
-- -----------------------------------------------------------------------------
select
  'step4_plan_access' as checkpoint,
  to_regclass('public.usage_media_months') is not null as usage_media_months,
  to_regprocedure('public.image_plan_limit(text)') is not null as rpc_image_plan_limit,
  to_regprocedure('public.video_plan_limit(text)') is not null as rpc_video_plan_limit,
  to_regprocedure('public.plan_limit(text)') is not null as rpc_plan_limit,
  to_regprocedure('public.tool_min_plan(text)') is not null as rpc_tool_min_plan,
  to_regprocedure('public.record_image_generation(text)') is not null
    as rpc_record_image_generation,
  to_regprocedure('public.record_video_generation(text)') is not null
    as rpc_record_video_generation,
  exists (select 1 from pg_constraint where conname = 'creations_tool_check')
    as creations_tool_check,
  (
    select pg_get_constraintdef(oid)
    from pg_constraint
    where conname = 'creations_tool_check'
  ) like '%calendrier%' as tool_check_includes_calendrier,
  (
    select pg_get_constraintdef(oid)
    from pg_constraint
    where conname = 'creations_tool_check'
  ) like '%visuels%' as tool_check_includes_visuels,
  (
    select c.relrowsecurity and c.relforcerowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'usage_media_months'
  ) as usage_media_rls_forced,
  -- Guard: A4b must not wipe A3 fail-closed statuses from effective_subscription_plan
  (
    select pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
    like '%paused%'
  ) as effective_plan_still_mentions_paused,
  (
    select pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
    like '%canceled%'
  ) as effective_plan_still_mentions_canceled,
  (
    select pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
    like '%incomplete_expired%'
  ) as effective_plan_still_mentions_incomplete_expired;

-- -----------------------------------------------------------------------------
-- STEP 5 — after add-image-creation-rpc.sql
-- EXPECT: 4-arg image RPC + creation-images bucket
-- -----------------------------------------------------------------------------
select
  'step5_image_rpc' as checkpoint,
  to_regprocedure('public.record_image_creation(text, text, text, boolean)') is not null
    as rpc_record_image_4,
  exists (select 1 from storage.buckets where id = 'creation-images') as bucket_creation_images,
  (
    select public from storage.buckets where id = 'creation-images'
  ) is false as bucket_is_private;

-- -----------------------------------------------------------------------------
-- STEP 6 — after add-marketing-calendar.sql
-- EXPECT: 3 tables + RLS forced
-- -----------------------------------------------------------------------------
select
  'step6_calendar' as checkpoint,
  to_regclass('public.marketing_calendars') is not null as marketing_calendars,
  to_regclass('public.marketing_campaigns') is not null as marketing_campaigns,
  to_regclass('public.marketing_posts') is not null as marketing_posts,
  (
    select bool_and(c.relrowsecurity and c.relforcerowsecurity)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('marketing_calendars', 'marketing_campaigns', 'marketing_posts')
  ) as calendar_rls_forced;

-- -----------------------------------------------------------------------------
-- STEP 7 — after add-api-request-guards.sql
-- EXPECT: 4 tables + claim_rate_limit
-- -----------------------------------------------------------------------------
select
  'step7_api_guards' as checkpoint,
  to_regclass('public.api_rate_windows') is not null as api_rate_windows,
  to_regclass('public.api_operation_locks') is not null as api_operation_locks,
  to_regclass('public.api_idempotency_keys') is not null as api_idempotency_keys,
  to_regclass('public.api_cost_events') is not null as api_cost_events,
  to_regprocedure('public.claim_rate_limit(text, integer, integer)') is not null
    as rpc_claim_rate_limit,
  to_regprocedure('public.acquire_operation_lock(text, integer)') is not null
    as rpc_acquire_operation_lock,
  to_regprocedure('public.begin_idempotent_operation(text, text, integer)') is not null
    as rpc_begin_idempotent;

-- -----------------------------------------------------------------------------
-- STEP 8 — after add-organizations-v1.sql
-- EXPECT: org tables + is_org_member + creations org columns
-- -----------------------------------------------------------------------------
select
  'step8_orgs' as checkpoint,
  to_regclass('public.organizations') is not null as organizations,
  to_regclass('public.organization_members') is not null as organization_members,
  to_regclass('public.organization_invitations') is not null as organization_invitations,
  to_regclass('public.establishments') is not null as establishments,
  to_regclass('public.org_campaigns') is not null as org_campaigns,
  to_regclass('public.org_campaign_contents') is not null as org_campaign_contents,
  to_regprocedure('public.is_org_member(uuid)') is not null as rpc_is_org_member,
  to_regprocedure('public.org_member_role(uuid)') is not null as rpc_org_member_role,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'creations'
      and column_name = 'organization_id'
  ) as creations_has_organization_id,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'creations'
      and column_name = 'establishment_id'
  ) as creations_has_establishment_id;

-- -----------------------------------------------------------------------------
-- STEP 9 — after add-org-shared-quotas-v1.sql
-- EXPECT: 5-arg RPCs present; 4-arg overloads DROPPED
-- -----------------------------------------------------------------------------
select
  'step9_shared_quotas' as checkpoint,
  to_regprocedure('public.org_billing_for_user(uuid)') is not null as rpc_org_billing,
  to_regprocedure('public.record_generation(text, text, text, boolean, uuid)') is not null
    as rpc_record_generation_5,
  to_regprocedure('public.record_image_creation(text, text, text, boolean, uuid)') is not null
    as rpc_record_image_5,
  to_regprocedure('public.record_generation(text, text, text, boolean)') is null
    as rpc_record_generation_4_removed,
  to_regprocedure('public.record_image_creation(text, text, text, boolean)') is null
    as rpc_record_image_4_removed;

-- -----------------------------------------------------------------------------
-- STEP 10 — after fix-org-service-role-grants-v1.sql
-- EXPECT: service_role INSERT on org tables
-- -----------------------------------------------------------------------------
select
  'step10_grants' as checkpoint,
  has_table_privilege('service_role', 'public.organizations', 'INSERT') as org_insert,
  has_table_privilege('service_role', 'public.organization_members', 'INSERT') as member_insert,
  has_table_privilege('service_role', 'public.establishments', 'INSERT') as est_insert,
  has_table_privilege('service_role', 'public.organization_invitations', 'INSERT')
    as invitation_insert,
  not has_table_privilege('anon', 'public.organizations', 'INSERT') as anon_cannot_insert;

-- -----------------------------------------------------------------------------
-- STEP 11 — BEFORE add-org-primary-unique-v1.sql (duplicates must be empty)
-- then AFTER: index exists
-- -----------------------------------------------------------------------------
-- Pre (must return 0 rows):
-- select organization_id, count(*) as primary_count
-- from public.establishments
-- where is_primary = true and archived_at is null
-- group by organization_id having count(*) > 1;

select
  'step11_primary_unique' as checkpoint,
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and indexname = 'establishments_one_primary_per_org'
  ) as org_primary_unique;

-- -----------------------------------------------------------------------------
-- FINAL — full matrix (same as verify-prod-schema-readonly.sql + extras)
-- -----------------------------------------------------------------------------
select
  'final' as checkpoint,
  to_regclass('public.subscriptions') is not null as subscriptions,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'subscriptions'
      and column_name = 'stripe_grace_expires_at'
  ) as stripe_grace_column,
  to_regclass('public.usage_media_months') is not null as usage_media_months,
  to_regclass('public.api_rate_windows') is not null as api_rate_windows,
  to_regclass('public.marketing_calendars') is not null as marketing_calendars,
  to_regclass('public.organizations') is not null as organizations,
  to_regprocedure('public.expire_stripe_payment_graces()') is not null as rpc_expire_graces,
  to_regprocedure('public.effective_subscription_plan(uuid)') is not null as rpc_effective_plan,
  to_regprocedure('public.record_generation(text, text, text, boolean, uuid)') is not null
    as rpc_record_generation_5,
  to_regprocedure('public.record_image_creation(text, text, text, boolean, uuid)') is not null
    as rpc_record_image_5,
  exists (select 1 from storage.buckets where id = 'creation-images') as bucket_creation_images,
  has_table_privilege('service_role', 'public.organizations', 'INSERT') as org_service_insert;
