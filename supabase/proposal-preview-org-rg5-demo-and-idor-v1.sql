-- =============================================================================
-- APPLIED on Preview livffvwtlwlyrfqetbwz (commercia-ai-preview) 2026-12-17.
-- NEVER Production without a separate explicit human SQL GO.
-- =============================================================================
-- Why (post A2/A3 Preview apply 2026-12-17):
--   1) A3 IDOR on effective_subscription_plan(uuid) blocked org members from
--      resolving billing_user_id ≠ auth.uid(), breaking record_generation(5).
--   2) record_generation(5-arg) still debited usage_months when p_demo=true and
--      used coalesce(p_demo, true) on insert.
--
-- This script:
--   - Replaces effective_subscription_plan with IDOR + org billing exception
--     (matches harden-stripe-paused-entitlements-v1.sql on main after audit).
--   - Replaces ONLY the 5-arg record_generation overload with demo reject
--     (does not DROP the A2 4-arg overload).
--   - Aligns 5-arg record_image_creation / record_video_creation demo reject
--     (CREATE OR REPLACE only — no DROP of any 4-arg media overloads).
-- =============================================================================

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

-- 5-arg org overload only (keep A2 4-arg intact).
create or replace function public.record_generation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean,
  p_establishment_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  billing_uid uuid;
  org_id uuid;
  member_role text;
  current_plan text;
  required_plan text;
  usage_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  used integer;
  monthly_limit integer;
  creation_id uuid;
  est_org uuid;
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

  if coalesce(p_demo, false) then
    raise exception 'demo generations must not use record_generation';
  end if;

  select o.organization_id, o.billing_user_id, o.member_role
    into org_id, billing_uid, member_role
  from public.org_billing_for_user(uid) o;

  if org_id is not null then
    if member_role not in ('owner', 'admin', 'editor') then
      raise exception 'org role cannot generate';
    end if;
    if p_establishment_id is not null then
      select e.organization_id into est_org
      from public.establishments e
      where e.id = p_establishment_id
        and e.archived_at is null;
      if est_org is null or est_org <> org_id then
        raise exception 'establishment not in organization';
      end if;
    end if;
  else
    billing_uid := uid;
    if p_establishment_id is not null then
      raise exception 'establishment requires organization';
    end if;
  end if;

  begin
    current_plan := public.effective_subscription_plan(billing_uid);
  exception
    when undefined_function then
      select plan into current_plan from public.subscriptions where user_id = billing_uid;
  end;
  if current_plan is null then
    raise exception 'account not found';
  end if;

  if org_id is not null and public.plan_rank(current_plan) < public.plan_rank('business') then
    raise exception 'plan does not include this tool';
  end if;

  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null or public.plan_rank(current_plan) < public.plan_rank(required_plan) then
    raise exception 'plan does not include this tool';
  end if;

  monthly_limit := public.plan_limit(current_plan);

  insert into public.usage_months (user_id, period, generation_count)
  values (billing_uid, usage_period, 0)
  on conflict (user_id, period) do nothing;

  select generation_count into used
  from public.usage_months
  where user_id = billing_uid and usage_months.period = usage_period
  for update;

  if used is null then
    raise exception 'quota row missing';
  end if;
  if used >= monthly_limit then
    raise exception 'monthly quota reached';
  end if;

  update public.usage_months
  set generation_count = generation_count + 1
  where user_id = billing_uid and usage_months.period = usage_period;

  insert into public.creations (
    user_id, tool, title, content, demo, organization_id, establishment_id
  )
  values (
    uid,
    p_tool,
    btrim(p_title),
    p_content,
    false,
    org_id,
    p_establishment_id
  )
  returning id into creation_id;

  return jsonb_build_object(
    'id', creation_id,
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1,
    'billing_user_id', billing_uid,
    'organization_id', org_id
  );
end;
$$;

revoke all on function public.record_generation(text, text, text, boolean, uuid) from public, anon;
grant execute on function public.record_generation(text, text, text, boolean, uuid) to authenticated;

-- Readonly verify (run separately):
-- select
--   pg_get_functiondef('public.effective_subscription_plan(uuid)'::regprocedure)
--     like '%billing_user_id = p_user_id%' as idor_allows_org_billing,
--   pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)
--     like '%demo generations must not use record_generation%' as rg5_rejects_demo,
--   to_regprocedure('public.record_generation(text,text,text,boolean)') is not null as a2_rg4_still_present;

-- -----------------------------------------------------------------------------
-- Image + video 5-arg: align demo reject with text RPC (objective 4).
-- CREATE OR REPLACE only — no DROP of A2 4-arg overloads.
-- -----------------------------------------------------------------------------
create or replace function public.record_image_creation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean default false,
  p_establishment_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  billing_uid uuid;
  org_id uuid;
  member_role text;
  current_plan text;
  required_plan text;
  usage_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  used integer;
  monthly_limit integer;
  creation_id uuid;
  est_org uuid;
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

  if coalesce(p_demo, false) then
    raise exception 'demo generations must not use record_image_creation';
  end if;

  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null then
    raise exception 'unknown tool';
  end if;

  select o.organization_id, o.billing_user_id, o.member_role
    into org_id, billing_uid, member_role
  from public.org_billing_for_user(uid) o;

  if org_id is not null then
    if member_role not in ('owner', 'admin', 'editor') then
      raise exception 'org role cannot generate';
    end if;
    if p_establishment_id is not null then
      select e.organization_id into est_org
      from public.establishments e
      where e.id = p_establishment_id
        and e.archived_at is null;
      if est_org is null or est_org <> org_id then
        raise exception 'establishment not in organization';
      end if;
    end if;
  else
    billing_uid := uid;
    if p_establishment_id is not null then
      raise exception 'establishment requires organization';
    end if;
  end if;

  begin
    current_plan := public.effective_subscription_plan(billing_uid);
  exception
    when undefined_function then
      select plan into current_plan from public.subscriptions where user_id = billing_uid;
  end;
  if current_plan is null then
    raise exception 'account not found';
  end if;

  if org_id is not null and public.plan_rank(current_plan) < public.plan_rank('business') then
    raise exception 'plan does not include this tool';
  end if;
  if public.plan_rank(current_plan) < public.plan_rank(required_plan) then
    raise exception 'plan does not include this tool';
  end if;

  monthly_limit := public.image_plan_limit(current_plan);
  if monthly_limit <= 0 then
    raise exception 'image quota not available on this plan';
  end if;

  insert into public.usage_media_months (user_id, period, image_count, video_count)
  values (billing_uid, usage_period, 0, 0)
  on conflict (user_id, period) do nothing;

  select image_count into used
  from public.usage_media_months
  where user_id = billing_uid and period = usage_period
  for update;

  if used is null then
    raise exception 'quota row missing';
  end if;
  if used >= monthly_limit then
    raise exception 'monthly image quota reached';
  end if;

  update public.usage_media_months
  set image_count = image_count + 1
  where user_id = billing_uid and period = usage_period;

  insert into public.creations (
    user_id, tool, title, content, demo, organization_id, establishment_id
  )
  values (
    uid,
    p_tool,
    btrim(p_title),
    p_content,
    false,
    org_id,
    p_establishment_id
  )
  returning id into creation_id;

  return jsonb_build_object(
    'id', creation_id,
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1,
    'billing_user_id', billing_uid,
    'organization_id', org_id
  );
end;
$$;

revoke all on function public.record_image_creation(text, text, text, boolean, uuid) from public, anon;
grant execute on function public.record_image_creation(text, text, text, boolean, uuid) to authenticated;

-- Optional video debit helper (ready when provider is operational). Same shared-pool rules.
create or replace function public.record_video_creation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean default false,
  p_establishment_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  billing_uid uuid;
  org_id uuid;
  member_role text;
  current_plan text;
  required_plan text;
  usage_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  used integer;
  monthly_limit integer;
  creation_id uuid;
  est_org uuid;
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

  if coalesce(p_demo, false) then
    raise exception 'demo generations must not use record_video_creation';
  end if;

  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null then
    raise exception 'unknown tool';
  end if;

  select o.organization_id, o.billing_user_id, o.member_role
    into org_id, billing_uid, member_role
  from public.org_billing_for_user(uid) o;

  if org_id is not null then
    if member_role not in ('owner', 'admin', 'editor') then
      raise exception 'org role cannot generate';
    end if;
    if p_establishment_id is not null then
      select e.organization_id into est_org
      from public.establishments e
      where e.id = p_establishment_id
        and e.archived_at is null;
      if est_org is null or est_org <> org_id then
        raise exception 'establishment not in organization';
      end if;
    end if;
  else
    billing_uid := uid;
    if p_establishment_id is not null then
      raise exception 'establishment requires organization';
    end if;
  end if;

  begin
    current_plan := public.effective_subscription_plan(billing_uid);
  exception
    when undefined_function then
      select plan into current_plan from public.subscriptions where user_id = billing_uid;
  end;
  if current_plan is null then
    raise exception 'account not found';
  end if;

  if org_id is not null and public.plan_rank(current_plan) < public.plan_rank('business') then
    raise exception 'plan does not include this tool';
  end if;
  if public.plan_rank(current_plan) < public.plan_rank(required_plan) then
    raise exception 'plan does not include this tool';
  end if;

  monthly_limit := public.video_plan_limit(current_plan);
  if monthly_limit <= 0 then
    raise exception 'video quota not available on this plan';
  end if;

  insert into public.usage_media_months (user_id, period, image_count, video_count)
  values (billing_uid, usage_period, 0, 0)
  on conflict (user_id, period) do nothing;

  select video_count into used
  from public.usage_media_months
  where user_id = billing_uid and period = usage_period
  for update;

  if used is null then
    raise exception 'quota row missing';
  end if;
  if used >= monthly_limit then
    raise exception 'monthly video quota reached';
  end if;

  update public.usage_media_months
  set video_count = video_count + 1
  where user_id = billing_uid and period = usage_period;

  insert into public.creations (
    user_id, tool, title, content, demo, organization_id, establishment_id
  )
  values (
    uid,
    p_tool,
    btrim(p_title),
    p_content,
    false,
    org_id,
    p_establishment_id
  )
  returning id into creation_id;

  return jsonb_build_object(
    'id', creation_id,
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1,
    'billing_user_id', billing_uid,
    'organization_id', org_id
  );
end;
$$;

revoke all on function public.record_video_creation(text, text, text, boolean, uuid) from public, anon;
grant execute on function public.record_video_creation(text, text, text, boolean, uuid) to authenticated;
