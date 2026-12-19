-- Commercia AI — active-organization billing and quotas.
-- Preview only: livffvwtlwlyrfqetbwz.supabase.co
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- DO NOT APPLY without explicit human GO.
-- Apply AFTER supabase/add-org-suspension-v1.sql.
-- Apply AFTER supabase/fix-preview-record-generation-4arg-org-billing-v1.sql
-- so the historical 4-arg overload cannot bypass organization billing.
-- Does NOT change Free/Premium/Pro/Business numeric quota limits.
-- Does NOT delete client data. Does NOT weaken RLS.
-- Does NOT drop Wave 7 / 5-arg functions. New 6-arg overloads are additive.
-- Existing 5-arg functions are CREATE OR REPLACE wrappers so current callers keep working.
--
-- Behaviour:
--   1 usable membership  → that organization.
--   >1 usable membership → p_organization_id is required and must match a verified membership.
--   memberships exist but none usable → fail closed (suspended / inaccessible). Never personal fallback.
--   0 membership → personal billing pool.
--   Never select an arbitrary organization among several rows.
--   authenticated callers may only resolve their own p_user.
--
-- Function owner remains the apply role (typically postgres / supabase_admin).
-- Rollback (Preview only, manual): supabase/rollback-org-active-billing-v1.sql
--   restores Wave 7 LIMIT 1 billing + 5-arg bodies and drops ONLY the new 6-arg / 2-arg overloads.
--   Does not restore the personal 4-arg body.

begin;

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'organizations'
      and column_name = 'suspended_at'
  ) then
    raise exception 'apply add-org-suspension-v1.sql first';
  end if;
end $$;

create or replace function public.org_billing_for_user(
  p_user uuid,
  p_organization_id uuid
)
returns table (organization_id uuid, billing_user_id uuid, member_role text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  membership_count integer;
  any_membership integer;
begin
  if p_user is null then
    raise exception 'authentication required';
  end if;

  if auth.uid() is not null and p_user is distinct from auth.uid() then
    raise exception 'forbidden';
  end if;

  if p_organization_id is not null then
    if not exists (
      select 1
      from public.organization_members m
      where m.user_id = p_user
        and m.organization_id = p_organization_id
    ) then
      raise exception 'organization forbidden';
    end if;

    if not exists (
      select 1
      from public.organizations o
      where o.id = p_organization_id
    ) then
      raise exception 'organization inaccessible';
    end if;

    if exists (
      select 1
      from public.organizations o
      where o.id = p_organization_id
        and o.suspended_at is not null
    ) then
      raise exception 'organization suspended';
    end if;

    return query
    select o.id, o.billing_user_id, m.role
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.user_id = p_user
      and m.organization_id = p_organization_id
      and o.suspended_at is null;
    return;
  end if;

  select count(*) into membership_count
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = p_user
    and o.suspended_at is null;

  if membership_count > 1 then
    raise exception 'organization selection required';
  end if;

  if membership_count = 1 then
    return query
    select o.id, o.billing_user_id, m.role
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.user_id = p_user
      and o.suspended_at is null;
    return;
  end if;

  select count(*) into any_membership
  from public.organization_members m
  where m.user_id = p_user;

  if any_membership > 0 then
    if exists (
      select 1
      from public.organization_members m
      join public.organizations o on o.id = m.organization_id
      where m.user_id = p_user
        and o.suspended_at is not null
    ) then
      raise exception 'organization suspended';
    end if;
    raise exception 'organization inaccessible';
  end if;
end;
$$;

revoke all on function public.org_billing_for_user(uuid, uuid) from public, anon, service_role;
grant execute on function public.org_billing_for_user(uuid, uuid) to authenticated;

-- Compatibility 1-arg overload: fail closed when several usable memberships exist.
create or replace function public.org_billing_for_user(p_user uuid)
returns table (organization_id uuid, billing_user_id uuid, member_role text)
language sql
stable
security definer
set search_path = public
as $$
  select * from public.org_billing_for_user(p_user, null);
$$;

revoke all on function public.org_billing_for_user(uuid) from public, anon, service_role;
grant execute on function public.org_billing_for_user(uuid) to authenticated;

create or replace function public.record_generation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean,
  p_establishment_id uuid,
  p_organization_id uuid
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
  from public.org_billing_for_user(uid, p_organization_id) o;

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

revoke all on function public.record_generation(text, text, text, boolean, uuid, uuid) from public, anon;
grant execute on function public.record_generation(text, text, text, boolean, uuid, uuid) to authenticated;

create or replace function public.record_generation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean,
  p_establishment_id uuid default null
)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public.record_generation(p_tool, p_title, p_content, p_demo, p_establishment_id, null);
$$;

revoke all on function public.record_generation(text, text, text, boolean, uuid) from public, anon;
grant execute on function public.record_generation(text, text, text, boolean, uuid) to authenticated;

create or replace function public.record_image_creation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean,
  p_establishment_id uuid,
  p_organization_id uuid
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
  from public.org_billing_for_user(uid, p_organization_id) o;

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

revoke all on function public.record_image_creation(text, text, text, boolean, uuid, uuid) from public, anon;
grant execute on function public.record_image_creation(text, text, text, boolean, uuid, uuid) to authenticated;

create or replace function public.record_image_creation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean default false,
  p_establishment_id uuid default null
)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public.record_image_creation(p_tool, p_title, p_content, p_demo, p_establishment_id, null);
$$;

revoke all on function public.record_image_creation(text, text, text, boolean, uuid) from public, anon;
grant execute on function public.record_image_creation(text, text, text, boolean, uuid) to authenticated;

create or replace function public.record_video_creation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean,
  p_establishment_id uuid,
  p_organization_id uuid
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
  from public.org_billing_for_user(uid, p_organization_id) o;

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

revoke all on function public.record_video_creation(text, text, text, boolean, uuid, uuid) from public, anon;
grant execute on function public.record_video_creation(text, text, text, boolean, uuid, uuid) to authenticated;

create or replace function public.record_video_creation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean default false,
  p_establishment_id uuid default null
)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public.record_video_creation(p_tool, p_title, p_content, p_demo, p_establishment_id, null);
$$;

revoke all on function public.record_video_creation(text, text, text, boolean, uuid) from public, anon;
grant execute on function public.record_video_creation(text, text, text, boolean, uuid) to authenticated;

-- Keep the historical 4-arg signature, but route it through org billing.
-- Idempotent if fix-preview-record-generation-4arg-org-billing-v1.sql already ran.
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
begin
  return public.record_generation(p_tool, p_title, p_content, p_demo, null::uuid);
end;
$$;

revoke all on function public.record_generation(text, text, text, boolean) from public, anon;
grant execute on function public.record_generation(text, text, text, boolean) to authenticated;

commit;
