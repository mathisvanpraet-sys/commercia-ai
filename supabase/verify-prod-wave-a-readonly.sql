-- =============================================================================
-- Wave A ONLY — post-wave readonly gate (Production syptbvgoahwbhxqotmdr)
-- Run AFTER steps 1→5 complete. No DDL/DML.
-- GO Wave A if wave_a_ok = true.
-- =============================================================================

select
  'wave_a_final' as checkpoint,
  -- #1
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'subscriptions'
      and column_name = 'stripe_grace_expires_at'
  ) as grace_column,
  to_regprocedure('public.expire_stripe_payment_graces()') is not null as rpc_expire_graces,
  (
    select pg_get_functiondef('public.mark_stripe_past_due(uuid,text,text,text)'::regprocedure)
    like '%stripe_grace_expires_at%'
  ) as mark_past_due_has_grace,
  -- #2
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
  ) as record_generation_mentions_incomplete_expired,
  -- #3
  to_regprocedure('public.effective_subscription_plan(uuid)') is not null as rpc_effective_plan,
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
  -- #4
  to_regclass('public.usage_media_months') is not null as usage_media_months,
  to_regprocedure('public.image_plan_limit(text)') is not null as rpc_image_plan_limit,
  exists (select 1 from pg_constraint where conname = 'creations_tool_check') as creations_tool_check,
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
  -- #5
  to_regprocedure('public.record_image_creation(text, text, text, boolean)') is not null
    as rpc_record_image_4,
  exists (select 1 from storage.buckets where id = 'creation-images') as bucket_creation_images,
  (
    select public from storage.buckets where id = 'creation-images'
  ) is false as bucket_is_private,
  -- still 4-arg only after Wave A (5-arg = Wave C #9)
  to_regprocedure('public.record_generation(text, text, text, boolean, uuid)') is null
    as still_no_generation_5arg,
  to_regprocedure('public.record_image_creation(text, text, text, boolean, uuid)') is null
    as still_no_image_5arg;

-- Operator: wave_a_ok = ALL of the true columns above are true
-- (still_no_*_5arg expected true until Wave C).
