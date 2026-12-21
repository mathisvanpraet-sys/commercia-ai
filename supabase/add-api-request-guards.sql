-- API request guards (rate limit, operation locks, idempotency, cost events).
-- Preview only: livffvwtlwlyrfqetbwz (commercia-ai-preview).
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- DO NOT APPLY without explicit human GO.
-- Wave B authenticated guards. Compatible with Wave A quotas/RPCs: does not
-- modify plans, Stripe prices, usage_months, usage_media_months, subscriptions,
-- record_generation, record_image_creation, or grace RPCs.
-- Independent of Wave C org tables. Apply IP companion AFTER this file:
--   supabase/add-ip-rate-windows-v1.sql
-- Safe to re-run (IF NOT EXISTS / CREATE OR REPLACE).
-- Rollback (Preview only, manual): supabase/rollback-api-request-guards-v1.sql
-- Verify companion IP/Wave B inventory: supabase/verify-ip-rate-windows-readonly.sql
--
-- Checklist before apply:
--   1) Confirm project = commercia-ai-preview (not Production).
--   2) Re-audit after any edit (variable naming, lock atomicity, allowlists).
--   3) Confirm no GRANT on tables to anon/authenticated (RPC-only access).
--
-- Security notes:
--   - All locals use v_* names to avoid PL/pgSQL column/variable collisions.
--   - Rate-limit ceilings are fixed in SQL (client p_limit / p_window ignored).
--   - generate:videos is capped at 6/min to match the application policy.
--   - Cost events allowlist: only plv_background; window fixed at 3600s.
--   - acquire_operation_lock uses pg_advisory_xact_lock for first-insert races.
--   - RLS is enabled AND forced; clients have no table grants.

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
alter table public.api_rate_windows force row level security;
alter table public.api_operation_locks force row level security;
alter table public.api_idempotency_keys force row level security;
alter table public.api_cost_events force row level security;

revoke all on table public.api_rate_windows from public, anon, authenticated;
revoke all on table public.api_operation_locks from public, anon, authenticated;
revoke all on table public.api_idempotency_keys from public, anon, authenticated;
revoke all on table public.api_cost_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Internal policy helpers (not granted to clients)
-- ---------------------------------------------------------------------------

create or replace function public.api_guard_rate_policy(p_bucket text)
returns table (rate_limit integer, window_seconds integer)
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  v_bucket text := nullif(btrim(coalesce(p_bucket, '')), '');
begin
  if v_bucket is null or char_length(v_bucket) > 120 then
    return;
  end if;

  -- Allowlist only. Client-supplied numeric limits are never trusted.
  -- Video must stay aligned with lib/server/request-guard-policy.ts (6/min).
  if v_bucket in ('generate:videos', 'image:videos') then
    rate_limit := 6;
    window_seconds := 60;
    return next;
    return;
  end if;

  if v_bucket ~ '^(generate|image):[a-z0-9_-]{1,40}$' then
    rate_limit := 8;
    window_seconds := 60;
    return next;
    return;
  end if;

  if v_bucket in ('plv:background', 'plv:save') then
    rate_limit := 8;
    window_seconds := 60;
    return next;
    return;
  end if;

  if v_bucket = 'avis:generate' then
    rate_limit := 8;
    window_seconds := 60;
    return next;
    return;
  end if;

  if v_bucket = 'calendrier:generate' then
    rate_limit := 6;
    window_seconds := 60;
    return next;
    return;
  end if;

  if v_bucket = 'avis:assist' then
    rate_limit := 20;
    window_seconds := 60;
    return next;
    return;
  end if;

  if v_bucket = 'calendrier:assist' then
    rate_limit := 12;
    window_seconds := 60;
    return next;
    return;
  end if;

  if v_bucket = 'plv:assist' then
    rate_limit := 12;
    window_seconds := 60;
    return next;
    return;
  end if;

  return;
end;
$$;

revoke all on function public.api_guard_rate_policy(text) from public, anon, authenticated;

create or replace function public.api_guard_cost_window_seconds(p_event_type text)
returns integer
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  v_event_type text := nullif(btrim(coalesce(p_event_type, '')), '');
begin
  if v_event_type = 'plv_background' then
    return 3600;
  end if;
  return null;
end;
$$;

revoke all on function public.api_guard_cost_window_seconds(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- claim_rate_limit: fixed window; p_limit/p_window_seconds IGNORED (compat only)
-- ---------------------------------------------------------------------------

create or replace function public.claim_rate_limit(
  p_bucket text,
  p_limit integer default null,
  p_window_seconds integer default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_bucket text := nullif(btrim(coalesce(p_bucket, '')), '');
  v_lim integer;
  v_window_secs integer;
  v_started timestamptz;
  v_hits integer;
  v_now timestamptz := timezone('utc', now());
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if v_bucket is null or char_length(v_bucket) > 120 then
    raise exception 'invalid bucket';
  end if;

  select pol.rate_limit, pol.window_seconds
    into v_lim, v_window_secs
  from public.api_guard_rate_policy(v_bucket) as pol;

  if v_lim is null or v_window_secs is null then
    -- Unknown bucket: deny (do not trust client ceilings).
    return false;
  end if;

  -- Explicitly ignore p_limit / p_window_seconds from the caller.
  perform p_limit, p_window_seconds;

  insert into public.api_rate_windows as w (user_id, bucket, window_started_at, hit_count)
  values (uid, v_bucket, v_now, 0)
  on conflict (user_id, bucket) do nothing;

  select w.window_started_at, w.hit_count
    into v_started, v_hits
  from public.api_rate_windows as w
  where w.user_id = uid
    and w.bucket = v_bucket
  for update;

  if v_started is null then
    raise exception 'rate window missing';
  end if;

  if v_started <= v_now - make_interval(secs => v_window_secs) then
    v_started := v_now;
    v_hits := 0;
  end if;

  if v_hits >= v_lim then
    update public.api_rate_windows as w
    set window_started_at = v_started,
        hit_count = v_hits
    where w.user_id = uid
      and w.bucket = v_bucket;
    return false;
  end if;

  update public.api_rate_windows as w
  set window_started_at = v_started,
      hit_count = v_hits + 1
  where w.user_id = uid
    and w.bucket = v_bucket;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Operation locks (advisory xact lock → atomic first acquire)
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
  v_lock_key text := nullif(btrim(coalesce(p_lock_key, '')), '');
  v_ttl integer := greatest(5, least(coalesce(p_ttl_seconds, 180), 900));
  v_now timestamptz := timezone('utc', now());
  v_existing_expires timestamptz;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if v_lock_key is null or char_length(v_lock_key) > 160 then
    raise exception 'invalid lock key';
  end if;

  -- Serialize concurrent first-insert races for this user+key.
  perform pg_advisory_xact_lock(hashtext(uid::text), hashtext(v_lock_key));

  select l.expires_at
    into v_existing_expires
  from public.api_operation_locks as l
  where l.user_id = uid
    and l.lock_key = v_lock_key
  for update;

  if found and v_existing_expires > v_now then
    return false;
  end if;

  insert into public.api_operation_locks as l (user_id, lock_key, expires_at, created_at)
  values (uid, v_lock_key, v_now + make_interval(secs => v_ttl), v_now)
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
  v_lock_key text := nullif(btrim(coalesce(p_lock_key, '')), '');
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if v_lock_key is null then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext(uid::text), hashtext(v_lock_key));

  delete from public.api_operation_locks as l
  where l.user_id = uid
    and l.lock_key = v_lock_key;
end;
$$;

-- ---------------------------------------------------------------------------
-- Idempotency (INSERT … ON CONFLICT for concurrent begins)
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
  v_idem text := nullif(btrim(coalesce(p_idem_key, '')), '');
  v_op text := nullif(btrim(coalesce(p_operation, '')), '');
  v_ttl integer := greatest(30, least(coalesce(p_ttl_seconds, 600), 86400));
  v_now timestamptz := timezone('utc', now());
  v_inserted_key text;
  v_status text;
  v_existing_op text;
  v_expires timestamptz;
  v_resp_status integer;
  v_resp_body jsonb;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if v_idem is null or char_length(v_idem) < 8 or char_length(v_idem) > 128 then
    raise exception 'invalid idempotency key';
  end if;
  if v_op is null or char_length(v_op) > 120 then
    raise exception 'invalid operation';
  end if;

  perform pg_advisory_xact_lock(hashtext(uid::text), hashtext('idem:' || v_idem));

  insert into public.api_idempotency_keys as k (
    user_id, idem_key, operation, status, expires_at, created_at, updated_at
  )
  values (
    uid, v_idem, v_op, 'in_progress',
    v_now + make_interval(secs => v_ttl), v_now, v_now
  )
  on conflict (user_id, idem_key) do nothing
  returning k.idem_key into v_inserted_key;

  select k.status, k.operation, k.expires_at, k.response_status, k.response_body
    into v_status, v_existing_op, v_expires, v_resp_status, v_resp_body
  from public.api_idempotency_keys as k
  where k.user_id = uid
    and k.idem_key = v_idem
  for update;

  if not found then
    raise exception 'idempotency row missing';
  end if;

  if v_inserted_key is not null then
    return jsonb_build_object('state', 'new');
  end if;

  if v_expires <= v_now or v_status = 'failed' then
    update public.api_idempotency_keys as k
    set operation = v_op,
        status = 'in_progress',
        response_status = null,
        response_body = null,
        expires_at = v_now + make_interval(secs => v_ttl),
        updated_at = v_now
    where k.user_id = uid
      and k.idem_key = v_idem;
    return jsonb_build_object('state', 'new');
  end if;

  if v_existing_op is distinct from v_op then
    raise exception 'idempotency key reused for different operation';
  end if;

  if v_status = 'in_progress' then
    return jsonb_build_object('state', 'in_progress');
  end if;

  if v_status = 'done' then
    return jsonb_build_object(
      'state', 'done',
      'response_status', v_resp_status,
      'response_body', coalesce(v_resp_body, '{}'::jsonb)
    );
  end if;

  -- Defensive fallback
  update public.api_idempotency_keys as k
  set operation = v_op,
      status = 'in_progress',
      response_status = null,
      response_body = null,
      expires_at = v_now + make_interval(secs => v_ttl),
      updated_at = v_now
  where k.user_id = uid
    and k.idem_key = v_idem;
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
  v_idem text := nullif(btrim(coalesce(p_idem_key, '')), '');
  v_now timestamptz := timezone('utc', now());
  v_body jsonb := coalesce(p_response_body, '{}'::jsonb);
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if v_idem is null then
    return;
  end if;
  if pg_column_size(v_body) > 8000 then
    v_body := jsonb_build_object('truncated', true);
  end if;

  update public.api_idempotency_keys as k
  set status = 'done',
      response_status = coalesce(p_response_status, 200),
      response_body = v_body,
      updated_at = v_now
  where k.user_id = uid
    and k.idem_key = v_idem
    and k.status = 'in_progress';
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
  v_idem text := nullif(btrim(coalesce(p_idem_key, '')), '');
  v_now timestamptz := timezone('utc', now());
begin
  if uid is null then
    raise exception 'authentication required';
  end if;
  if v_idem is null then
    return;
  end if;

  update public.api_idempotency_keys as k
  set status = 'failed',
      response_status = null,
      response_body = null,
      updated_at = v_now
  where k.user_id = uid
    and k.idem_key = v_idem
    and k.status = 'in_progress';
end;
$$;

-- ---------------------------------------------------------------------------
-- Cost events — allowlist plv_background only; window fixed at 3600s
-- ---------------------------------------------------------------------------

create or replace function public.count_cost_events(
  p_event_type text,
  p_window_seconds integer default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_event_type text := nullif(btrim(coalesce(p_event_type, '')), '');
  v_window_secs integer;
  v_total integer;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;

  v_window_secs := public.api_guard_cost_window_seconds(v_event_type);
  if v_window_secs is null then
    raise exception 'invalid event type';
  end if;

  -- Ignore caller window (compat arg only).
  perform p_window_seconds;

  select count(*)::integer
    into v_total
  from public.api_cost_events as e
  where e.user_id = uid
    and e.event_type = v_event_type
    and e.created_at > timezone('utc', now()) - make_interval(secs => v_window_secs);

  return coalesce(v_total, 0);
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
  v_event_type text := nullif(btrim(coalesce(p_event_type, '')), '');
begin
  if uid is null then
    raise exception 'authentication required';
  end if;

  if public.api_guard_cost_window_seconds(v_event_type) is null then
    raise exception 'invalid event type';
  end if;

  insert into public.api_cost_events as e (user_id, event_type)
  values (uid, v_event_type);
end;
$$;

-- Soft-cap helper documentation: app enforces used < 5 before OpenAI;
-- record only after success. SQL allowlists event type + fixed 3600s window.
-- Limit constant for operators:
--   PLV backgrounds: max 5 successful events / user / 3600 seconds.

-- ---------------------------------------------------------------------------
-- Purge expired guard rows (no business data). service_role only.
-- ---------------------------------------------------------------------------

create or replace function public.purge_expired_api_request_guards(
  p_cost_event_retention_seconds integer default 604800
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_retention integer := greatest(3600, least(coalesce(p_cost_event_retention_seconds, 604800), 2592000));
  v_locks integer := 0;
  v_idem integer := 0;
  v_events integer := 0;
  v_windows integer := 0;
begin
  delete from public.api_operation_locks as l
  where l.expires_at <= v_now;
  get diagnostics v_locks = row_count;

  delete from public.api_idempotency_keys as k
  where k.expires_at <= v_now;
  get diagnostics v_idem = row_count;

  delete from public.api_cost_events as e
  where e.created_at <= v_now - make_interval(secs => v_retention);
  get diagnostics v_events = row_count;

  -- Drop rate windows idle for more than 2 days.
  delete from public.api_rate_windows as w
  where w.window_started_at <= v_now - interval '2 days';
  get diagnostics v_windows = row_count;

  return jsonb_build_object(
    'locks_deleted', v_locks,
    'idempotency_deleted', v_idem,
    'cost_events_deleted', v_events,
    'rate_windows_deleted', v_windows,
    'cost_retention_seconds', v_retention
  );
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
revoke all on function public.purge_expired_api_request_guards(integer) from public, anon, authenticated;

grant execute on function public.claim_rate_limit(text, integer, integer) to authenticated;
grant execute on function public.acquire_operation_lock(text, integer) to authenticated;
grant execute on function public.release_operation_lock(text) to authenticated;
grant execute on function public.begin_idempotent_operation(text, text, integer) to authenticated;
grant execute on function public.complete_idempotent_operation(text, integer, jsonb) to authenticated;
grant execute on function public.fail_idempotent_operation(text) to authenticated;
grant execute on function public.count_cost_events(text, integer) to authenticated;
grant execute on function public.record_cost_event(text) to authenticated;
grant execute on function public.purge_expired_api_request_guards(integer) to service_role;

commit;

-- Optional checks after apply on commercia-ai-preview:
-- select to_regprocedure('public.claim_rate_limit(text,integer,integer)') is not null;
-- select to_regprocedure('public.acquire_operation_lock(text,integer)') is not null;
-- select to_regprocedure('public.count_cost_events(text,integer)') is not null;
-- select public.api_guard_rate_policy('generate:instagram'); -- should yield 8/60 (as definer/owner)
-- Manual purge (service role / SQL editor): select public.purge_expired_api_request_guards();
