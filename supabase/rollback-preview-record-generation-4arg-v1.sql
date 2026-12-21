-- Rollback of fix-preview-record-generation-4arg-org-billing-v1.sql
-- Preview only. NEVER Production. DO NOT APPLY without explicit human GO.
-- Restores the live Preview 4-arg body captured 2026-12-19 (md5 971d9020fac74efe6d35b8c0f9090321).
-- This restore reopens the personal quota path and the org billing bypass.
-- Does not drop 5-arg / 6-arg overloads. Does not delete rows.
-- Keep the 4-arg wrapper unless a human explicitly wants the previous insecure body.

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
