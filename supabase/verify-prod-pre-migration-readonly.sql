-- =============================================================================
-- Production PRE-MIGRATION gate — READONLY ONLY
-- Target: syptbvgoahwbhxqotmdr (Production) — NEVER Preview
-- No INSERT / UPDATE / DELETE / DROP / CREATE / ALTER
-- Paste in Supabase SQL Editor BEFORE any migration file.
-- =============================================================================
-- Expected baseline (2026-12-16 live audit):
--   PRESENT: subscriptions, stripe_events, creations, creations_tool_check,
--            mark_stripe_past_due (legacy billing, no grace), record_generation(4),
--            tool_min_plan, apply_stripe_*
--   ABSENT:  stripe_grace_expires_at, expire_stripe_payment_graces,
--            effective_subscription_plan, usage_media_months, api_*, marketing_*,
--            organizations*, shopify_*, creation-images/videos buckets,
--            record_* 5-arg, image_plan_limit
-- GO if: present_ok = true AND absent_ok = true (all gap flags false).
-- =============================================================================

with checks as (
  select
    -- Already present (must stay true)
    to_regclass('public.subscriptions') is not null as subscriptions,
    to_regclass('public.stripe_events') is not null as stripe_events,
    to_regclass('public.creations') is not null as creations,
    exists (
      select 1 from pg_constraint where conname = 'creations_tool_check'
    ) as creations_tool_check,
    to_regprocedure('public.mark_stripe_past_due(uuid, text, text, text)') is not null
      as rpc_mark_past_due,
    to_regprocedure('public.apply_stripe_cancellation(uuid, text)') is not null
      as rpc_apply_cancellation,
    to_regprocedure('public.record_generation(text, text, text, boolean)') is not null
      as rpc_record_generation_4,
    to_regprocedure('public.tool_min_plan(text)') is not null as rpc_tool_min_plan,

    -- Gaps (must be false before Wave A–C apply)
    exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'subscriptions'
        and column_name = 'stripe_grace_expires_at'
    ) as stripe_grace_column,
    to_regprocedure('public.expire_stripe_payment_graces()') is not null as rpc_expire_graces,
    (
      select pg_get_functiondef('public.mark_stripe_past_due(uuid,text,text,text)'::regprocedure)
      like '%stripe_grace_expires_at%'
    ) as mark_past_due_has_grace,
    to_regprocedure('public.effective_subscription_plan(uuid)') is not null as rpc_effective_plan,
    to_regclass('public.usage_media_months') is not null as usage_media_months,
    to_regprocedure('public.image_plan_limit(text)') is not null as rpc_image_plan_limit,
    to_regprocedure('public.record_image_creation(text, text, text, boolean)') is not null
      as rpc_record_image_4,
    to_regprocedure('public.record_generation(text, text, text, boolean, uuid)') is not null
      as rpc_record_generation_5,
    to_regprocedure('public.record_image_creation(text, text, text, boolean, uuid)') is not null
      as rpc_record_image_5,
    to_regclass('public.api_rate_windows') is not null as api_rate_windows,
    to_regclass('public.api_operation_locks') is not null as api_operation_locks,
    to_regclass('public.api_idempotency_keys') is not null as api_idempotency_keys,
    to_regclass('public.api_cost_events') is not null as api_cost_events,
    to_regclass('public.marketing_calendars') is not null as marketing_calendars,
    to_regclass('public.marketing_campaigns') is not null as marketing_campaigns,
    to_regclass('public.marketing_posts') is not null as marketing_posts,
    to_regclass('public.organizations') is not null as organizations,
    to_regclass('public.organization_members') is not null as organization_members,
    to_regclass('public.shopify_connections') is not null as shopify_connections,
    exists (select 1 from storage.buckets where id = 'creation-images') as bucket_creation_images,
    exists (select 1 from storage.buckets where id = 'creation-videos') as bucket_creation_videos,
    exists (
      select 1 from pg_indexes
      where schemaname = 'public' and indexname = 'establishments_one_primary_per_org'
    ) as org_primary_unique,

    -- Inventory (informational)
    (
      select count(*)::int
      from information_schema.columns
      where table_schema = 'public' and table_name = 'subscriptions'
    ) as subscriptions_col_count,
    current_user as current_role
)
select
  c.*,
  (
    c.subscriptions
    and c.stripe_events
    and c.creations
    and c.creations_tool_check
    and c.rpc_mark_past_due
    and c.rpc_apply_cancellation
    and c.rpc_record_generation_4
    and c.rpc_tool_min_plan
  ) as present_ok,
  (
    not c.stripe_grace_column
    and not c.rpc_expire_graces
    and not coalesce(c.mark_past_due_has_grace, false)
    and not c.rpc_effective_plan
    and not c.usage_media_months
    and not c.rpc_image_plan_limit
    and not c.rpc_record_image_4
    and not c.rpc_record_generation_5
    and not c.rpc_record_image_5
    and not c.api_rate_windows
    and not c.marketing_calendars
    and not c.organizations
    and not c.bucket_creation_images
    and not c.org_primary_unique
  ) as absent_ok,
  (
    select string_agg(column_name, ',' order by ordinal_position)
    from information_schema.columns
    where table_schema = 'public' and table_name = 'subscriptions'
  ) as subscriptions_columns
from checks c;
