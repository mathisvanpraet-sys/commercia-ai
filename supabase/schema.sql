-- Commercia AI schema for PostgreSQL on Supabase.
-- Official SQL only. This script creates empty tables. It does not delete rows.

create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  shop_name text not null default '',
  mode text not null default 'demo' check (mode in ('demo', 'live')),
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'premium', 'pro', 'business')),
  source text not null default 'test' check (source = 'test'),
  updated_at timestamptz not null default now()
);

create table public.usage_months (
  user_id uuid not null references auth.users (id) on delete cascade,
  period text not null check (period ~ '^[0-9]{4}-[0-9]{2}$'),
  generation_count integer not null default 0 check (generation_count >= 0),
  primary key (user_id, period)
);

create table public.creations (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tool text not null check (
    tool in (
      'instagram',
      'facebook',
      'descriptions',
      'publications',
      'promotions',
      'tiktok',
      'calendrier',
      'assistant'
    )
  ),
  title text not null,
  content text not null,
  demo boolean not null default true,
  created_at timestamptz not null default now()
);

create index creations_user_created_idx on public.creations (user_id, created_at desc);

create table public.contact_messages (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_months enable row level security;
alter table public.creations enable row level security;
alter table public.contact_messages enable row level security;

alter table public.profiles force row level security;
alter table public.subscriptions force row level security;
alter table public.usage_months force row level security;
alter table public.creations force row level security;
alter table public.contact_messages force row level security;

revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.subscriptions from public, anon, authenticated;
revoke all on table public.usage_months from public, anon, authenticated;
revoke all on table public.creations from public, anon, authenticated;
revoke all on table public.contact_messages from public, anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (name, shop_name, mode) on table public.profiles to authenticated;
grant select on table public.subscriptions to authenticated;
grant select on table public.usage_months to authenticated;
grant select, delete on table public.creations to authenticated;

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy usage_months_select on public.usage_months
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy creations_select on public.creations
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy creations_delete on public.creations
  for delete to authenticated
  using (user_id = (select auth.uid()));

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

create or replace function public.plan_rank(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'free' then 0
    when 'premium' then 1
    when 'pro' then 2
    when 'business' then 3
    else -1
  end;
$$;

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
    when 'calendrier' then 'pro'
    when 'assistant' then 'pro'
    else null
  end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, shop_name, mode, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'shop_name', ''),
    'demo',
    'member'
  );
  insert into public.subscriptions (user_id, plan, source)
  values (new.id, 'free', 'test');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and current_user not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'role cannot be changed';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
  before update of role on public.profiles
  for each row execute function public.protect_profile_role();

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

  select plan into current_plan
  from public.subscriptions
  where user_id = uid;
  if current_plan is null then
    raise exception 'account not found';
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
  values (uid, p_tool, btrim(p_title), p_content, coalesce(p_demo, true))
  returning id into creation_id;

  return jsonb_build_object(
    'id', creation_id,
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1
  );
end;
$$;

create or replace function public.set_plan(p_user_id uuid, p_plan text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_plan not in ('free', 'premium', 'pro', 'business') then
    raise exception 'unknown plan';
  end if;
  update public.subscriptions
  set plan = p_plan, source = 'test', updated_at = now()
  where user_id = p_user_id;
  if not found then
    raise exception 'account not found';
  end if;
end;
$$;

revoke all on function public.plan_limit(text) from public, anon, authenticated;
revoke all on function public.plan_rank(text) from public, anon, authenticated;
revoke all on function public.tool_min_plan(text) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.protect_profile_role() from public, anon, authenticated;
revoke all on function public.record_generation(text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.set_plan(uuid, text) from public, anon, authenticated;

grant execute on function public.record_generation(text, text, text, boolean) to authenticated;
grant execute on function public.set_plan(uuid, text) to service_role;

create or replace function public.submit_contact_message(
  p_name text,
  p_email text,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_name is null or char_length(btrim(p_name)) < 2 or char_length(p_name) > 80 then
    raise exception 'invalid name';
  end if;
  if p_email is null
     or char_length(btrim(p_email)) > 200
     or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'invalid email';
  end if;
  if p_message is null or char_length(btrim(p_message)) < 10 or char_length(p_message) > 1000 then
    raise exception 'invalid message';
  end if;

  insert into public.contact_messages (name, email, message)
  values (btrim(p_name), btrim(p_email), btrim(p_message));
end;
$$;

revoke all on function public.submit_contact_message(text, text, text) from public;
grant execute on function public.submit_contact_message(text, text, text) to anon, authenticated;
