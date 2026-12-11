-- Adds the Business plan. Does not delete rows, tables, or accounts.
-- Existing free, premium and pro rows stay valid.
-- Quotas are read from the plan at generation time. This file does not rewrite usage counters.
-- Does not replace record_generation. That function already calls plan_limit.

begin;

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    join lateral unnest(con.conkey) as cols(attnum) on true
    join pg_attribute att on att.attrelid = rel.oid and att.attnum = cols.attnum
    where nsp.nspname = 'public'
      and rel.relname = 'subscriptions'
      and con.contype = 'c'
      and att.attname = 'plan'
  loop
    execute format('alter table public.subscriptions drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.subscriptions
  add constraint subscriptions_plan_check
  check (plan in ('free', 'premium', 'pro', 'business'));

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
revoke all on function public.set_plan(uuid, text) from public, anon, authenticated;
grant execute on function public.set_plan(uuid, text) to service_role;

commit;

select public.plan_limit('free') as free_limit,
       public.plan_limit('premium') as premium_limit,
       public.plan_limit('pro') as pro_limit,
       public.plan_limit('business') as business_limit;
