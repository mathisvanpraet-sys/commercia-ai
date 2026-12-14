-- API request guards (rate limit, operation locks, idempotency, cost events).
-- Preview only: apply manually in the SQL Editor of commercia-ai-preview.
-- Does NOT touch Production unless you run it there.
-- Does NOT modify plans, Stripe prices, usage_months, usage_media_months,
-- subscriptions, record_generation, record_image_creation, or grace RPCs.
-- Safe to re-run (IF NOT EXISTS / CREATE OR REPLACE).
--
-- Checklist before apply:
--   1) Confirm project = commercia-ai-preview (not Production).
--   2) Review tables + SECURITY DEFINER functions below.
--   3) Confirm no GRANT on tables to anon/authenticated (RPC-only access).

begin;

-- ---------------------------------------------------------------------------
-- Tables (RLS on, no policies for clients → deny by default)
-- ---------------------------------------------------------------------------

create table if not exists public.api_rate_windows (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null,
  window_started_at timestamptz not null,
  hit_count integer not null default 0,
  primary key (user_id, bucket),
  constraint api_rate_windows_bucket_len check (char_length(bucket) between 1 and 120),
  constraint api_rate_windows_hit_nonneg check (hit_count >= 0)
);

create table if not exists public.api_operation_locks (
  user_id uuid not null references auth.users (id) on delete cascade,
  lock_key text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, lock_key),
  constraint api_operation_locks_key_len check (char_length(lock_key) between 1 and 160)
);

create table if not exists public.api_idempotency_keys (
  user_id uuid not null references auth.users (id) on delete cascade,
  idem_key text not null,
  operation text not null,
  status text not null,
  response_status integer,
  response_body jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, idem_key),
  constraint api_idempotency_keys_key_len check (char_length(idem_key) between 8 and 128),
  constraint api_idempotency_keys_op_len check (char_length(operation) between 1 and 120),
  constraint api_idempotency_keys_status_ok check (
    status in ('in_progress', 'done', 'failed')
  )
);

create table if not exists public.api_cost_events (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint api_cost_events_type_len check (char_length(event_type) between 1 and 80)
);

create index if not exists api_cost_events_user_type_created_idx
  on public.api_cost_events (user_id, event_type, created_at desc);

create index if not exists api_operation_locks_expires_idx
  on public.api_operation_locks (expires_at);

create index if not exists api_idempotency_keys_expires_idx
  on public.api_idempotency_keys (expires_at);

alter table public.api_rate_windows enable row level security;
alter table public.api_operation_locks enable row level security;
alter table public.api_idempotency_keys enable row level security;
alter table public.api_cost_events enable row level security;

revoke all on table public.api_rate_windows from public, anon, authenticated;
revoke all on table public.api_operation_locks from public, anon, authenticated;
revoke all on table public.api_idempotency_keys from public, anon, authenticated;
revoke all on table public.api_cost_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- claim_rate_limit: fixed window counter; returns true if allowed
-- ---------------------------------------------------------------------------

create or replace function public.claim_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  started timestamptz;
  hits integer;
  now_utc timestamptz := timezone('utc', now());
  window_secs integer := greatest(1, least(coalesce(p_window_seconds, 60), 86400));
  lim integer := greatest(1, least(coalesce(p_limit, 1), 10000));
  bucket text := nullif(btrim(coalesce(p_bucket, '')), '');
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if bucket is null or char_length(bucket) > 120 then
    raise exception 'invalid bucket';
  end if;

  insert into public.api_rate_windows (user_id, bucket, window_started_at, hit_count)
  values (uid, bucket, now_utc, 0)
  on conflict (user_id, bucket) do nothing;

  select window_started_at, hit_count
    into started, hits
  from public.api_rate_windows
  where user_id = uid and bucket = bucket
  for update;

  if started is null then
    raise exception 'rate window missing';
  end if;

  if started <= now_utc - make_interval(secs => window_secs) then
    started := now_utc;
    hits := 0;
  end if;

  if hits >= lim then
    update public.api_rate_windows
    set window_started_at = started, hit_count = hits
    where user_id = uid and bucket = bucket;
    return false;
  end if;

  update public.api_rate_windows
  set window_started_at = started, hit_count = hits + 1
  where user_id = uid and bucket = bucket;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Operation locks
-- ---------------------------------------------------------------------------

create or replace function public.acquire_operation_lock(
  p_lock_key text,
  p_ttl_seconds integer default 180
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  lock_key text := nullif(btrim(coalesce(p_lock_key, '')), '');
  ttl integer := greatest(5, least(coalesce(p_ttl_seconds, 180), 900));
  now_utc timestamptz := timezone('utc', now());
  existing_expires timestamptz;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if lock_key is null or char_length(lock_key) > 160 then
    raise exception 'invalid lock key';
  end if;

  select expires_at into existing_expires
  from public.api_operation_locks
  where user_id = uid and lock_key = lock_key
  for update;

  if found and existing_expires > now_utc then
    return false;
  end if;

  insert into public.api_operation_locks (user_id, lock_key, expires_at, created_at)
  values (uid, lock_key, now_utc + make_interval(secs => ttl), now_utc)
  on conflict (user_id, lock_key) do update
    set expires_at = excluded.expires_at,
        created_at = excluded.created_at;

  return true;
end;
$$;

create or replace function public.release_operation_lock(
  p_lock_key text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  lock_key text := nullif(btrim(coalesce(p_lock_key, '')), '');
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if lock_key is null then
    return;
  end if;

  delete from public.api_operation_locks
  where user_id = uid and lock_key = lock_key;
end;
$$;

-- ---------------------------------------------------------------------------
-- Idempotency
-- ---------------------------------------------------------------------------

create or replace function public.begin_idempotent_operation(
  p_idem_key text,
  p_operation text,
  p_ttl_seconds integer default 600
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  idem text := nullif(btrim(coalesce(p_idem_key, '')), '');
  op text := nullif(btrim(coalesce(p_operation, '')), '');
  ttl integer := greatest(30, least(coalesce(p_ttl_seconds, 600), 86400));
  now_utc timestamptz := timezone('utc', now());
  row_status text;
  row_op text;
  row_expires timestamptz;
  row_resp_status integer;
  row_resp_body jsonb;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if idem is null or char_length(idem) < 8 or char_length(idem) > 128 then
    raise exception 'invalid idempotency key';
  end if;
  if op is null or char_length(op) > 120 then
    raise exception 'invalid operation';
  end if;

  select status, operation, expires_at, response_status, response_body
    into row_status, row_op, row_expires, row_resp_status, row_resp_body
  from public.api_idempotency_keys
  where user_id = uid and idem_key = idem
  for update;

  if found then
    if row_expires <= now_utc or row_status = 'failed' then
      update public.api_idempotency_keys
      set operation = op,
          status = 'in_progress',
          response_status = null,
          response_body = null,
          expires_at = now_utc + make_interval(secs => ttl),
          updated_at = now_utc
      where user_id = uid and idem_key = idem;
      return jsonb_build_object('state', 'new');
    end if;

    if row_op is distinct from op then
      raise exception 'idempotency key reused for different operation';
    end if;

    if row_status = 'in_progress' then
      return jsonb_build_object('state', 'in_progress');
    end if;

    if row_status = 'done' then
      return jsonb_build_object(
        'state', 'done',
        'response_status', row_resp_status,
        'response_body', coalesce(row_resp_body, '{}'::jsonb)
      );
    end if;
  end if;

  insert into public.api_idempotency_keys (
    user_id, idem_key, operation, status, expires_at, created_at, updated_at
  )
  values (
    uid, idem, op, 'in_progress',
    now_utc + make_interval(secs => ttl), now_utc, now_utc
  );

  return jsonb_build_object('state', 'new');
end;
$$;

create or replace function public.complete_idempotent_operation(
  p_idem_key text,
  p_response_status integer,
  p_response_body jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  idem text := nullif(btrim(coalesce(p_idem_key, '')), '');
  now_utc timestamptz := timezone('utc', now());
  body jsonb := coalesce(p_response_body, '{}'::jsonb);
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if idem is null then
    return;
  end if;
  if pg_column_size(body) > 8000 then
    body := jsonb_build_object('truncated', true);
  end if;

  update public.api_idempotency_keys
  set status = 'done',
      response_status = coalesce(p_response_status, 200),
      response_body = body,
      updated_at = now_utc
  where user_id = uid
    and idem_key = idem
    and status = 'in_progress';
end;
$$;

create or replace function public.fail_idempotent_operation(
  p_idem_key text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  idem text := nullif(btrim(coalesce(p_idem_key, '')), '');
  now_utc timestamptz := timezone('utc', now());
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if idem is null then
    return;
  end if;

  update public.api_idempotency_keys
  set status = 'failed',
      response_status = null,
      response_body = null,
      updated_at = now_utc
  where user_id = uid
    and idem_key = idem
    and status = 'in_progress';
end;
$$;

-- ---------------------------------------------------------------------------
-- Cost events (success-only counters, e.g. plv_background)
-- ---------------------------------------------------------------------------

create or replace function public.count_cost_events(
  p_event_type text,
  p_window_seconds integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  event_type text := nullif(btrim(coalesce(p_event_type, '')), '');
  window_secs integer := greatest(1, least(coalesce(p_window_seconds, 3600), 86400));
  total integer;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if event_type is null or char_length(event_type) > 80 then
    raise exception 'invalid event type';
  end if;

  select count(*)::integer into total
  from public.api_cost_events
  where user_id = uid
    and event_type = event_type
    and created_at > timezone('utc', now()) - make_interval(secs => window_secs);

  return coalesce(total, 0);
end;
$$;

create or replace function public.record_cost_event(
  p_event_type text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  event_type text := nullif(btrim(coalesce(p_event_type, '')), '');
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if event_type is null or char_length(event_type) > 80 then
    raise exception 'invalid event type';
  end if;

  insert into public.api_cost_events (user_id, event_type)
  values (uid, event_type);
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke all on function public.claim_rate_limit(text, integer, integer) from public, anon;
revoke all on function public.acquire_operation_lock(text, integer) from public, anon;
revoke all on function public.release_operation_lock(text) from public, anon;
revoke all on function public.begin_idempotent_operation(text, text, integer) from public, anon;
revoke all on function public.complete_idempotent_operation(text, integer, jsonb) from public, anon;
revoke all on function public.fail_idempotent_operation(text) from public, anon;
revoke all on function public.count_cost_events(text, integer) from public, anon;
revoke all on function public.record_cost_event(text) from public, anon;

grant execute on function public.claim_rate_limit(text, integer, integer) to authenticated;
grant execute on function public.acquire_operation_lock(text, integer) to authenticated;
grant execute on function public.release_operation_lock(text) to authenticated;
grant execute on function public.begin_idempotent_operation(text, text, integer) to authenticated;
grant execute on function public.complete_idempotent_operation(text, integer, jsonb) to authenticated;
grant execute on function public.fail_idempotent_operation(text) to authenticated;
grant execute on function public.count_cost_events(text, integer) to authenticated;
grant execute on function public.record_cost_event(text) to authenticated;

commit;

-- Optional checks after apply on commercia-ai-preview:
-- select to_regprocedure('public.claim_rate_limit(text,integer,integer)') is not null;
-- select to_regprocedure('public.acquire_operation_lock(text,integer)') is not null;
-- select to_regprocedure('public.count_cost_events(text,integer)') is not null;
