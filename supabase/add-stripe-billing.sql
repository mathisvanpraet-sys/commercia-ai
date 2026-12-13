-- Stripe billing (TEST). Safe additive migration.
-- Does NOT delete tables, rows, or accounts.
-- Does NOT change plan quotas (5 / 80 / 300 / 1000).
-- Does NOT touch admin RPCs (record_admin_generation, etc.).
-- Idempotent: safe to re-run in the Supabase SQL editor.
-- Apply manually when ready. Do not run from the app.

begin;

-- 1) Idempotent event log (UNIQUE event_id)
create table if not exists public.stripe_events (
  event_id text primary key,
  event_type text not null,
  claimed_at timestamptz not null default now()
);

alter table public.stripe_events enable row level security;
alter table public.stripe_events force row level security;

revoke all on table public.stripe_events from public, anon, authenticated;

-- 2) Stripe linkage on subscriptions (additive columns)
alter table public.subscriptions
  add column if not exists stripe_customer_id text;

alter table public.subscriptions
  add column if not exists stripe_subscription_id text;

alter table public.subscriptions
  add column if not exists stripe_price_id text;

alter table public.subscriptions
  add column if not exists stripe_status text;

-- Distinguish test/admin grants from Stripe-backed plans (idempotent).
-- Drop any CHECK on subscriptions.source (legacy source = 'test' only, or prior runs),
-- then add subscriptions_source_check only if missing.
do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select distinct con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    join lateral unnest(con.conkey) as cols(attnum) on true
    join pg_attribute att on att.attrelid = rel.oid and att.attnum = cols.attnum
    where nsp.nspname = 'public'
      and rel.relname = 'subscriptions'
      and con.contype = 'c'
      and att.attname = 'source'
  loop
    execute format('alter table public.subscriptions drop constraint %I', constraint_name);
  end loop;

  if not exists (
    select 1
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'subscriptions'
      and con.conname = 'subscriptions_source_check'
  ) then
    alter table public.subscriptions
      add constraint subscriptions_source_check
      check (source in ('test', 'stripe'));
  end if;
end $$;

create unique index if not exists subscriptions_stripe_subscription_id_uidx
  on public.subscriptions (stripe_subscription_id)
  where stripe_subscription_id is not null;

-- 3) Claim an event once (concurrent-safe). Returns true if this worker owns processing.
create or replace function public.claim_stripe_event(p_event_id text, p_event_type text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed_id text;
begin
  if p_event_id is null or char_length(btrim(p_event_id)) < 3 then
    raise exception 'invalid event id';
  end if;
  insert into public.stripe_events (event_id, event_type)
  values (btrim(p_event_id), coalesce(nullif(btrim(p_event_type), ''), 'unknown'))
  on conflict (event_id) do nothing
  returning event_id into claimed_id;
  return claimed_id is not null;
end;
$$;

-- Release a claim after a processing failure so Stripe retries can reclaim.
create or replace function public.release_stripe_event(p_event_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.stripe_events
  where event_id = btrim(p_event_id);
end;
$$;

-- Activate / renew a paid plan after verified Stripe payment.
create or replace function public.apply_stripe_subscription(
  p_user_id uuid,
  p_plan text,
  p_stripe_customer_id text,
  p_stripe_subscription_id text,
  p_stripe_price_id text,
  p_stripe_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_plan not in ('premium', 'pro', 'business') then
    raise exception 'unknown paid plan';
  end if;
  if p_stripe_price_id is null or char_length(btrim(p_stripe_price_id)) = 0 then
    raise exception 'missing stripe price';
  end if;

  update public.subscriptions
  set
    plan = p_plan,
    source = 'stripe',
    stripe_customer_id = nullif(btrim(coalesce(p_stripe_customer_id, '')), ''),
    stripe_subscription_id = nullif(btrim(coalesce(p_stripe_subscription_id, '')), ''),
    stripe_price_id = btrim(p_stripe_price_id),
    stripe_status = coalesce(nullif(btrim(coalesce(p_stripe_status, '')), ''), 'active'),
    updated_at = now()
  where user_id = p_user_id;

  if not found then
    raise exception 'account not found';
  end if;
end;
$$;

-- Cancellation / expiration: back to free, clear Stripe ids.
-- Requires a non-empty Stripe subscription id that matches the row on file.
create or replace function public.apply_stripe_cancellation(
  p_user_id uuid,
  p_stripe_subscription_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  sub_id text := nullif(btrim(coalesce(p_stripe_subscription_id, '')), '');
begin
  if sub_id is null then
    raise exception 'stripe subscription id required';
  end if;

  update public.subscriptions
  set
    plan = 'free',
    source = 'stripe',
    stripe_customer_id = null,
    stripe_subscription_id = null,
    stripe_price_id = null,
    stripe_status = 'canceled',
    updated_at = now()
  where user_id = p_user_id
    and stripe_subscription_id = sub_id;

  if not found then
    raise exception 'subscription mismatch or account not found';
  end if;
end;
$$;

-- Payment failed / past_due: keep current plan entitlements, record status only.
create or replace function public.mark_stripe_past_due(
  p_user_id uuid,
  p_stripe_subscription_id text,
  p_stripe_price_id text,
  p_stripe_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_stripe_status, '') not in ('past_due', 'unpaid') then
    raise exception 'invalid past due status';
  end if;

  update public.subscriptions
  set
    stripe_status = p_stripe_status,
    stripe_subscription_id = coalesce(
      nullif(btrim(coalesce(p_stripe_subscription_id, '')), ''),
      stripe_subscription_id
    ),
    stripe_price_id = coalesce(
      nullif(btrim(coalesce(p_stripe_price_id, '')), ''),
      stripe_price_id
    ),
    updated_at = now()
  where user_id = p_user_id;

  if not found then
    raise exception 'account not found';
  end if;
end;
$$;

-- Keep legacy set_plan for non-Stripe/admin tooling; still source = test only.
-- (Unchanged quotas / admin behaviour.)

revoke all on function public.claim_stripe_event(text, text) from public, anon, authenticated;
revoke all on function public.release_stripe_event(text) from public, anon, authenticated;
revoke all on function public.apply_stripe_subscription(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.apply_stripe_cancellation(uuid, text) from public, anon, authenticated;
revoke all on function public.mark_stripe_past_due(uuid, text, text, text) from public, anon, authenticated;

grant execute on function public.claim_stripe_event(text, text) to service_role;
grant execute on function public.release_stripe_event(text) to service_role;
grant execute on function public.apply_stripe_subscription(uuid, text, text, text, text, text) to service_role;
grant execute on function public.apply_stripe_cancellation(uuid, text) to service_role;
grant execute on function public.mark_stripe_past_due(uuid, text, text, text) to service_role;

commit;
