-- Harden Stripe payment-failure grace entitlements (Preview first, then Production).
-- Apply manually in the Supabase SQL Editor of the TARGET project only.
-- Does NOT delete accounts, tables, or rows. Safe to re-run (CREATE OR REPLACE).
--
-- Behavior:
--   Before checking tool/quota rights, materialize expired graces for auth.uid()
--   using the same filter as expire_stripe_payment_graces (single-user scope).
--   Then resolve entitlements with the same fail-closed rules as
--   effective_subscription_plan (A3): paused / canceled / incomplete_expired → free;
--   past_due/unpaid keeps paid plan only while grace clock is still in the future.
--   Rules are inlined so this RPC is safe even before A3 creates the helper.
--
-- Prerequisite: add-stripe-payment-grace.sql already applied
--   (column stripe_grace_expires_at + expire_stripe_payment_graces).

begin;

create or replace function public.record_generation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  current_plan text;
  row_status text;
  row_grace timestamptz;
  required_plan text;
  usage_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  used integer;
  monthly_limit integer;
  creation_id uuid;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if p_title is null or char_length(btrim(p_title)) = 0 or char_length(p_title) > 400 then
    raise exception 'invalid title';
  end if;
  if p_content is null or char_length(btrim(p_content)) = 0 or char_length(p_content) > 20000 then
    raise exception 'invalid content';
  end if;

  -- Demo must never debit usage_months. App uses saveDemoCreation; reject RPC demo path.
  if coalesce(p_demo, false) then
    raise exception 'demo generations must not use record_generation';
  end if;

  -- Materialize expired payment-failure grace for this user only (idempotent).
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

  select s.plan, s.stripe_status, s.stripe_grace_expires_at
    into current_plan, row_status, row_grace
  from public.subscriptions s
  where s.user_id = uid;
  if current_plan is null then
    raise exception 'account not found';
  end if;

  -- Fail closed: paused / canceled / incomplete_expired never keep paid rights.
  -- Keep in sync with public.effective_subscription_plan (A3) and lib/billing/entitlements.ts.
  if current_plan in ('premium', 'pro', 'business')
     and coalesce(row_status, '') in ('paused', 'canceled', 'incomplete_expired') then
    current_plan := 'free';
  elsif current_plan in ('premium', 'pro', 'business')
     and coalesce(row_status, '') in ('past_due', 'unpaid') then
    -- Fail closed: past_due/unpaid without a future grace clock → free entitlements.
    -- Active grace (expires_at > now) keeps the paid plan.
    if row_grace is null or row_grace <= timezone('utc', now()) then
      current_plan := 'free';
    end if;
  end if;

  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null or public.plan_rank(current_plan) < public.plan_rank(required_plan) then
    raise exception 'plan does not include this tool';
  end if;

  monthly_limit := public.plan_limit(current_plan);

  insert into public.usage_months (user_id, period, generation_count)
  values (uid, usage_period, 0)
  on conflict (user_id, period) do nothing;

  select generation_count into used
  from public.usage_months
  where user_id = uid and usage_months.period = usage_period
  for update;

  if used is null then
    raise exception 'quota row missing';
  end if;
  if used >= monthly_limit then
    raise exception 'monthly quota reached';
  end if;

  update public.usage_months
  set generation_count = generation_count + 1
  where user_id = uid and usage_months.period = usage_period;

  insert into public.creations (user_id, tool, title, content, demo)
  values (uid, p_tool, btrim(p_title), p_content, false)
  returning id into creation_id;

  return jsonb_build_object(
    'id', creation_id,
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1
  );
end;
$$;

revoke all on function public.record_generation(text, text, text, boolean) from public, anon;
grant execute on function public.record_generation(text, text, text, boolean) to authenticated;

commit;
