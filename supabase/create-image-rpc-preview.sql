-- Preview only (commercia-ai-preview). Manual apply in SQL Editor.
-- Creates public.record_image_creation — safe version (no subscriptions UPDATE).
-- Prerequisites: sync-plan-access-v2.sql already applied
--   (tool_min_plan, plan_rank, image_plan_limit, effective_subscription_plan,
--    usage_media_months, creations with visuels in tool check).
-- Does NOT: touch bucket/policies, record_generation, Stripe IDs, or other functions.
-- Safe to re-run (CREATE OR REPLACE).
--
-- API contract (app/api/media/image/route.ts):
--   rpc('record_image_creation', { p_tool, p_title, p_content, p_demo })
--   returns jsonb { id, used, limit, remaining }

begin;

create or replace function public.record_image_creation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean default false
)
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
  creation_id uuid;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;

  if p_title is null or length(btrim(p_title)) = 0 or length(p_title) > 400 then
    raise exception 'invalid title';
  end if;
  if p_content is null or length(btrim(p_content)) = 0 or length(p_content) > 20000 then
    raise exception 'invalid content';
  end if;

  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null then
    raise exception 'unknown tool';
  end if;

  -- Read-only entitlements (mirrors effectivePlan / effective_subscription_plan).
  -- Does not materialize free or clear Stripe customer / subscription / price IDs.
  -- Mass expiry remains the job of expire_stripe_payment_graces.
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

  insert into public.creations (user_id, tool, title, content, demo)
  values (uid, p_tool, btrim(p_title), p_content, coalesce(p_demo, false))
  returning id into creation_id;

  return jsonb_build_object(
    'id', creation_id,
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1
  );
end;
$$;

revoke all on function public.record_image_creation(text, text, text, boolean) from public, anon;
grant execute on function public.record_image_creation(text, text, text, boolean) to authenticated;

commit;

-- Optional check after apply:
-- select to_regprocedure('public.record_image_creation(text, text, text, boolean)') is not null
--   as record_image_creation_exists;
