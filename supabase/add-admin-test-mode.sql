-- Admin test mode for Commercia AI (owner only).
-- Safe to run on an existing project. Does not delete rows, tables, or client plans.
-- Does NOT create any function that lets a user change their own role.
-- Does NOT touch public.usage_months, public.subscriptions, or payment tables.
-- Role promotion remains: SQL Editor / service_role only (protect_profile_role).

-- 1) Separate test quotas (never touches public.usage_months).
create table if not exists public.admin_test_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  period text not null check (period ~ '^[0-9]{4}-[0-9]{2}$'),
  generation_count integer not null default 0 check (generation_count >= 0),
  primary key (user_id, period)
);

alter table public.admin_test_usage enable row level security;
alter table public.admin_test_usage force row level security;

-- No direct INSERT/UPDATE/DELETE for clients. Writes only via SECURITY DEFINER RPC.
revoke all on table public.admin_test_usage from public, anon, authenticated;
grant select on table public.admin_test_usage to authenticated;

drop policy if exists admin_test_usage_select on public.admin_test_usage;
drop policy if exists admin_test_usage_insert on public.admin_test_usage;
drop policy if exists admin_test_usage_update on public.admin_test_usage;

create policy admin_test_usage_select on public.admin_test_usage
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles as p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

-- Write policies for FORCE RLS when the SECURITY DEFINER owner has no BYPASSRLS.
-- authenticated still has no INSERT/UPDATE privilege, so these are not usable directly by clients.
create policy admin_test_usage_insert on public.admin_test_usage
  for insert
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles as p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

create policy admin_test_usage_update on public.admin_test_usage
  for update
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles as p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles as p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

-- 2) Record a generation for admins only. Ignores subscriptions.plan / client quotas.
--    Members calling this RPC always get "admin required".
--    Empty search_path + fully qualified names (SECURITY DEFINER hardening).
--    tool_min_plan is used only as a tool allowlist (null => unknown tool), not as a plan grant.
create or replace function public.record_admin_generation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  uid uuid := (select auth.uid());
  caller_role text;
  usage_period text := pg_catalog.to_char(pg_catalog.timezone('utc', pg_catalog.now()), 'YYYY-MM');
  used integer;
  monthly_limit integer := 500;
  creation_id uuid;
  required_plan text;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;

  select p.role into caller_role
  from public.profiles as p
  where p.id = uid;

  if caller_role is distinct from 'admin' then
    raise exception 'admin required';
  end if;

  if p_title is null
     or pg_catalog.char_length(pg_catalog.btrim(p_title)) = 0
     or pg_catalog.char_length(p_title) > 400 then
    raise exception 'invalid title';
  end if;
  if p_content is null
     or pg_catalog.char_length(pg_catalog.btrim(p_content)) = 0
     or pg_catalog.char_length(p_content) > 20000 then
    raise exception 'invalid content';
  end if;

  -- Allowlist of known tools only. Does not compare subscriptions.plan / plan_rank.
  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null then
    raise exception 'unknown tool';
  end if;

  insert into public.admin_test_usage (user_id, period, generation_count)
  values (uid, usage_period, 0)
  on conflict (user_id, period) do nothing;

  select u.generation_count into used
  from public.admin_test_usage as u
  where u.user_id = uid and u.period = usage_period
  for update;

  if used is null then
    raise exception 'quota row missing';
  end if;
  if used >= monthly_limit then
    raise exception 'admin test quota reached';
  end if;

  update public.admin_test_usage as u
  set generation_count = u.generation_count + 1
  where u.user_id = uid and u.period = usage_period;

  insert into public.creations (user_id, tool, title, content, demo)
  values (
    uid,
    p_tool,
    pg_catalog.btrim(p_title),
    p_content,
    pg_catalog.coalesce(p_demo, true)
  )
  returning id into creation_id;

  return pg_catalog.jsonb_build_object(
    'id', creation_id,
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1,
    'adminTest', true
  );
end;
$$;

revoke all on function public.record_admin_generation(text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.record_admin_generation(text, text, text, boolean)
  to authenticated;

-- 3) Promote YOUR account only (run separately in SQL Editor after replacing the UUID).
--    Never expose this as an RPC callable by authenticated users.
--    Existing protections (unchanged by this script):
--      - grant update (name, shop_name, mode) only — role is not updatable by members
--      - trigger protect_profile_role blocks role changes except service_role/postgres/supabase_admin
--
-- update public.profiles
-- set role = 'admin'
-- where id = '00000000-0000-0000-0000-000000000000';
--
-- Optional check:
-- select id, role from public.profiles where id = '00000000-0000-0000-0000-000000000000';
