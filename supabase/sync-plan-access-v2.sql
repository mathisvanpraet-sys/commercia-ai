-- Sync plan access matrix V2 (Preview first, then Production).
-- Apply manually in the Supabase SQL Editor of the TARGET project only.
-- Does NOT delete accounts, tables (except recreating CHECK), or unrelated rows.
-- Safe to re-run (CREATE OR REPLACE / IF NOT EXISTS patterns).
--
-- Syncs with lib/billing/plan-access.ts:
--   text quotas: 5 / 80 / 300 / 1000
--   image quotas: 0 / 20 / 50 / 150
--   video quotas: 0 / 0 / 5 / 20
-- Prerequisite: subscriptions + creations + plan_limit + record_generation exist.
-- Prefer applying harden-stripe-grace-entitlements.sql before or after this script.

begin;

-- 1) Allow new tool slugs on creations
alter table public.creations
  drop constraint if exists creations_tool_check;

alter table public.creations
  add constraint creations_tool_check check (
    tool in (
      'instagram',
      'facebook',
      'descriptions',
      'publications',
      'promotions',
      'tiktok',
      'calendrier',
      'assistant',
      'visuels',
      'plv',
      'avis',
      'videos',
      'shopify'
    )
  );

-- 2) Mirror tool_min_plan
create or replace function public.tool_min_plan(p_tool text)
returns text
language sql
immutable
as $$
  select case p_tool
    when 'instagram' then 'free'
    when 'facebook' then 'free'
    when 'descriptions' then 'free'
    when 'publications' then 'free'
    when 'promotions' then 'premium'
    when 'tiktok' then 'premium'
    when 'visuels' then 'premium'
    when 'plv' then 'premium'
    when 'avis' then 'premium'
    when 'calendrier' then 'pro'
    when 'assistant' then 'pro'
    when 'videos' then 'pro'
    when 'shopify' then 'business'
    else null
  end;
$$;

-- 3) Keep text plan_limit aligned
create or replace function public.plan_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'free' then 5
    when 'premium' then 80
    when 'pro' then 300
    when 'business' then 1000
    else 0
  end;
$$;

create or replace function public.image_plan_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'free' then 0
    when 'premium' then 20
    when 'pro' then 50
    when 'business' then 150
    else 0
  end;
$$;

create or replace function public.video_plan_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'free' then 0
    when 'premium' then 0
    when 'pro' then 5
    when 'business' then 20
    else 0
  end;
$$;

-- 4) Media usage table
create table if not exists public.usage_media_months (
  user_id uuid not null references auth.users (id) on delete cascade,
  period text not null,
  image_count integer not null default 0 check (image_count >= 0),
  video_count integer not null default 0 check (video_count >= 0),
  primary key (user_id, period)
);

alter table public.usage_media_months enable row level security;
alter table public.usage_media_months force row level security;

revoke all on table public.usage_media_months from public, anon, authenticated;
grant select on table public.usage_media_months to authenticated;

drop policy if exists usage_media_months_select on public.usage_media_months;
create policy usage_media_months_select on public.usage_media_months
  for select to authenticated
  using (user_id = auth.uid());

-- Helper: effective plan for auth.uid()
-- Keep paused/canceled/incomplete_expired fail-closed aligned with
-- harden-stripe-paused-entitlements-v1.sql (must not regress if this
-- script runs after that migration).
create or replace function public.effective_subscription_plan(p_user_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  row_plan text;
  row_status text;
  row_grace timestamptz;
begin
  -- IDOR guard + org billing exception (see harden-stripe-paused-entitlements-v1.sql).
  if auth.uid() is not null and p_user_id is distinct from auth.uid() then
    if to_regclass('public.organization_members') is null
       or to_regclass('public.organizations') is null
       or not exists (
         select 1
         from public.organization_members m
         join public.organizations o on o.id = m.organization_id
         where m.user_id = auth.uid()
           and o.billing_user_id = p_user_id
       ) then
      raise exception 'forbidden';
    end if;
  end if;

  select s.plan, s.stripe_status, s.stripe_grace_expires_at
    into row_plan, row_status, row_grace
  from public.subscriptions s
  where s.user_id = p_user_id;

  if row_plan is null then
    return null;
  end if;

  -- Fail closed: paused / canceled / incomplete_expired never keep paid rights.
  if row_plan in ('premium', 'pro', 'business')
     and coalesce(row_status, '') in ('paused', 'canceled', 'incomplete_expired') then
    return 'free';
  end if;

  if row_plan in ('premium', 'pro', 'business')
     and coalesce(row_status, '') in ('past_due', 'unpaid') then
    if row_grace is null or row_grace <= timezone('utc', now()) then
      return 'free';
    end if;
  end if;

  return row_plan;
end;
$$;

revoke all on function public.effective_subscription_plan(uuid) from public, anon, authenticated;
grant execute on function public.effective_subscription_plan(uuid) to authenticated, service_role;

-- 5) Record image generation (plan + quota; no-op consume if limit 0)
create or replace function public.record_image_generation(p_tool text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  current_plan text;
  required_plan text;
  usage_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  used integer;
  monthly_limit integer;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;

  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null then
    raise exception 'unknown tool';
  end if;

  -- Materialize expired grace for this user (same filter as expire_stripe_payment_graces).
  update public.subscriptions
  set
    plan = 'free',
    source = 'stripe',
    stripe_customer_id = null,
    stripe_subscription_id = null,
    stripe_price_id = null,
    stripe_status = 'canceled',
    stripe_grace_expires_at = null,
    updated_at = now()
  where user_id = uid
    and plan in ('premium', 'pro', 'business')
    and stripe_status in ('past_due', 'unpaid')
    and stripe_grace_expires_at is not null
    and stripe_grace_expires_at <= timezone('utc', now());

  current_plan := public.effective_subscription_plan(uid);
  if current_plan is null then
    raise exception 'account not found';
  end if;
  if public.plan_rank(current_plan) < public.plan_rank(required_plan) then
    raise exception 'plan does not include this tool';
  end if;

  monthly_limit := public.image_plan_limit(current_plan);
  if monthly_limit <= 0 then
    raise exception 'image quota not available on this plan';
  end if;

  insert into public.usage_media_months (user_id, period, image_count, video_count)
  values (uid, usage_period, 0, 0)
  on conflict (user_id, period) do nothing;

  select image_count into used
  from public.usage_media_months
  where user_id = uid and period = usage_period
  for update;

  if used is null then
    raise exception 'quota row missing';
  end if;
  if used >= monthly_limit then
    raise exception 'monthly image quota reached';
  end if;

  update public.usage_media_months
  set image_count = image_count + 1
  where user_id = uid and period = usage_period;

  return jsonb_build_object(
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1
  );
end;
$$;

create or replace function public.record_video_generation(p_tool text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  current_plan text;
  required_plan text;
  usage_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  used integer;
  monthly_limit integer;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;

  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null then
    raise exception 'unknown tool';
  end if;

  update public.subscriptions
  set
    plan = 'free',
    source = 'stripe',
    stripe_customer_id = null,
    stripe_subscription_id = null,
    stripe_price_id = null,
    stripe_status = 'canceled',
    stripe_grace_expires_at = null,
    updated_at = now()
  where user_id = uid
    and plan in ('premium', 'pro', 'business')
    and stripe_status in ('past_due', 'unpaid')
    and stripe_grace_expires_at is not null
    and stripe_grace_expires_at <= timezone('utc', now());

  current_plan := public.effective_subscription_plan(uid);
  if current_plan is null then
    raise exception 'account not found';
  end if;
  if public.plan_rank(current_plan) < public.plan_rank(required_plan) then
    raise exception 'plan does not include this tool';
  end if;

  monthly_limit := public.video_plan_limit(current_plan);
  if monthly_limit <= 0 then
    raise exception 'video quota not available on this plan';
  end if;

  insert into public.usage_media_months (user_id, period, image_count, video_count)
  values (uid, usage_period, 0, 0)
  on conflict (user_id, period) do nothing;

  select video_count into used
  from public.usage_media_months
  where user_id = uid and period = usage_period
  for update;

  if used is null then
    raise exception 'quota row missing';
  end if;
  if used >= monthly_limit then
    raise exception 'monthly video quota reached';
  end if;

  update public.usage_media_months
  set video_count = video_count + 1
  where user_id = uid and period = usage_period;

  return jsonb_build_object(
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1
  );
end;
$$;

revoke all on function public.image_plan_limit(text) from public, anon, authenticated;
revoke all on function public.video_plan_limit(text) from public, anon, authenticated;
revoke all on function public.record_image_generation(text) from public, anon;
revoke all on function public.record_video_generation(text) from public, anon;

grant execute on function public.record_image_generation(text) to authenticated;
grant execute on function public.record_video_generation(text) to authenticated;

commit;
