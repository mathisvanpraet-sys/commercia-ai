-- Commercia AI — rollback of add-org-active-billing-v1.sql
-- Preview only: livffvwtlwlyrfqetbwz.supabase.co
-- NEVER apply on Production. DO NOT APPLY without explicit human GO.
-- Restores the live Preview Wave 7 state captured 2026-12-19:
--   org_billing_for_user(uuid) LIMIT 1
--   5-arg record_* plpgsql bodies calling org_billing_for_user(uid)
-- Drops ONLY the additive 6-arg / 2-arg overloads.
-- Does NOT drop 5-arg or historical 4-arg record_generation.
-- Does NOT drop suspended_at and does NOT delete rows.
-- Does NOT restore the insecure personal 4-arg body; keep the 4-arg wrapper if it was applied.
-- After rollback, keep ORG_ACTIVE_BILLING_RPC unset.

begin;

create or replace function public.org_billing_for_user(p_user uuid)
returns table (organization_id uuid, billing_user_id uuid, member_role text)
language sql
stable
security definer
set search_path = public
as $$
  select o.id, o.billing_user_id, m.role
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = p_user
  limit 1;
$$;

revoke all on function public.org_billing_for_user(uuid) from public, anon, service_role;
grant execute on function public.org_billing_for_user(uuid) to authenticated;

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
  values (uid, p_tool, btrim(p_title), p_content, false, org_id, p_establishment_id)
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

drop function if exists public.record_generation(text, text, text, boolean, uuid, uuid);
drop function if exists public.record_image_creation(text, text, text, boolean, uuid, uuid);
drop function if exists public.record_video_creation(text, text, text, boolean, uuid, uuid);
drop function if exists public.org_billing_for_user(uuid, uuid);

commit;
