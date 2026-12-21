-- Wave B companion: persistent IP rate windows for unauthenticated routes.
-- Preview only: livffvwtlwlyrfqetbwz.supabase.co
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- DO NOT APPLY without explicit human GO.
-- Apply AFTER supabase/add-api-request-guards.sql (authenticated Wave B RPCs).
-- Compatible with Wave A quotas and Wave C org tables: neither is modified.
-- Rollback Preview: supabase/rollback-ip-rate-windows-v1.sql first, then
-- supabase/rollback-api-request-guards-v1.sql.
-- Does NOT modify plans, Stripe prices, usage_months, or record_generation.
-- Safe to re-run (IF NOT EXISTS / CREATE OR REPLACE).
-- Stores SHA-256 hashes of bucket+IP. Raw IP addresses are never written.
-- Client-supplied numeric limits are ignored; ceilings live in SQL.
-- Rollback (Preview only, manual): supabase/rollback-ip-rate-windows-v1.sql

begin;

create table if not exists public.api_ip_rate_windows (
  key_hash text primary key,
  bucket text not null,
  window_started_at timestamptz not null,
  hit_count integer not null default 0,
  constraint api_ip_rate_windows_hash_len check (char_length(key_hash) = 64),
  constraint api_ip_rate_windows_bucket_len check (char_length(bucket) between 1 and 80),
  constraint api_ip_rate_windows_hit_nonneg check (hit_count >= 0)
);

alter table public.api_ip_rate_windows enable row level security;
alter table public.api_ip_rate_windows force row level security;

revoke all on table public.api_ip_rate_windows from public, anon, authenticated;

create or replace function public.api_ip_rate_policy(p_bucket text)
returns table (rate_limit integer, window_seconds integer)
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  v_bucket text := nullif(btrim(coalesce(p_bucket, '')), '');
begin
  if v_bucket is null or char_length(v_bucket) > 80 then
    return;
  end if;

  if v_bucket = 'auth:login' then
    rate_limit := 20; window_seconds := 600; return next; return;
  end if;
  if v_bucket = 'auth:register' then
    rate_limit := 8; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'auth:forgot' then
    rate_limit := 5; window_seconds := 600; return next; return;
  end if;
  if v_bucket = 'auth:reset' then
    rate_limit := 10; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'auth:verification' then
    rate_limit := 5; window_seconds := 600; return next; return;
  end if;
  if v_bucket = 'contact' then
    rate_limit := 5; window_seconds := 600; return next; return;
  end if;
  if v_bucket = 'feedback' then
    rate_limit := 8; window_seconds := 600; return next; return;
  end if;
  if v_bucket = 'account:delete' then
    rate_limit := 5; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'billing:checkout' then
    rate_limit := 10; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'billing:portal' then
    rate_limit := 10; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'ops:preview-auth-sync-password' then
    rate_limit := 10; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'ops:preview-auth-callback-e2e' then
    rate_limit := 8; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'ops:preview-stripe-e2e:post' then
    rate_limit := 60; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'ops:preview-stripe-prices:get' then
    rate_limit := 20; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'ops:preview-stripe-prices:post' then
    rate_limit := 5; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'ops:preview-stripe-audit:get' then
    rate_limit := 30; window_seconds := 3600; return next; return;
  end if;
  if v_bucket = 'ops:preview-stripe-audit:post' then
    rate_limit := 10; window_seconds := 3600; return next; return;
  end if;

  return;
end;
$$;

revoke all on function public.api_ip_rate_policy(text) from public, anon, authenticated;

create or replace function public.claim_ip_rate_limit(
  p_key_hash text,
  p_bucket text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text := lower(nullif(btrim(coalesce(p_key_hash, '')), ''));
  v_bucket text := nullif(btrim(coalesce(p_bucket, '')), '');
  v_lim integer;
  v_window_secs integer;
  v_started timestamptz;
  v_hits integer;
  v_now timestamptz := timezone('utc', now());
begin
  if v_hash is null or v_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid key hash';
  end if;
  if v_bucket is null then
    raise exception 'invalid bucket';
  end if;

  select pol.rate_limit, pol.window_seconds
    into v_lim, v_window_secs
  from public.api_ip_rate_policy(v_bucket) as pol;

  if v_lim is null or v_window_secs is null then
    return false;
  end if;

  insert into public.api_ip_rate_windows as w (key_hash, bucket, window_started_at, hit_count)
  values (v_hash, v_bucket, v_now, 0)
  on conflict (key_hash) do nothing;

  select w.window_started_at, w.hit_count
    into v_started, v_hits
  from public.api_ip_rate_windows as w
  where w.key_hash = v_hash
  for update;

  if v_started is null then
    raise exception 'rate window missing';
  end if;

  if v_started <= v_now - make_interval(secs => v_window_secs) then
    update public.api_ip_rate_windows
      set window_started_at = v_now,
          hit_count = 1,
          bucket = v_bucket
    where key_hash = v_hash;
    return true;
  end if;

  if v_hits >= v_lim then
    return false;
  end if;

  update public.api_ip_rate_windows
    set hit_count = hit_count + 1
  where key_hash = v_hash;
  return true;
end;
$$;

revoke all on function public.claim_ip_rate_limit(text, text) from public, anon, authenticated;
grant execute on function public.claim_ip_rate_limit(text, text) to service_role;

commit;
