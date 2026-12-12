-- Manual security harden for admin RPC (C1).
-- Do NOT run automatically from the app. Apply in Supabase SQL Editor after review.
-- Does not delete client data, plans, or usage_months.
--
-- Goal: a user with profiles.role = 'admin' who is NOT in admin_allowlist
-- cannot use record_admin_generation (closes the gap vs ADMIN_USER_IDS on Vercel).
--
-- After this script, insert ONLY your owner UUID:
--   insert into public.admin_allowlist (user_id)
--   values ('TON_UUID_SUPABASE_AUTH')
--   on conflict do nothing;

create table if not exists public.admin_allowlist (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_allowlist enable row level security;
alter table public.admin_allowlist force row level security;

revoke all on table public.admin_allowlist from public, anon, authenticated;
-- No client SELECT/INSERT/UPDATE: managed only via SQL Editor / service_role.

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
  allowlisted boolean := false;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;

  select exists (
    select 1 from public.admin_allowlist as a where a.user_id = uid
  ) into allowlisted;

  if not allowlisted then
    raise exception 'admin required';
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
    coalesce(p_demo, true)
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
