-- Stripe payment-failure grace (Preview / TEST first).
-- Apply manually in the Supabase SQL Editor of the TARGET project only.
-- Does NOT delete accounts. Does NOT touch Production unless you run it there.
-- Safe to re-run (IF NOT EXISTS / CREATE OR REPLACE).
--
-- Policy:
--   mark_stripe_past_due keeps paid plans and sets stripe_grace_expires_at
--   once (coalesce) to now() + 7 days.
--   expire_stripe_payment_graces moves expired rows to free.
--   Trigger on Preview: manual GET /api/billing/expire-graces + Bearer CRON_SECRET
--   (Vercel Cron is Production-only; no automatic cron is configured yet).
--   apply_stripe_cancellation clears grace (voluntary cancel).

begin;

alter table public.subscriptions
  add column if not exists stripe_grace_expires_at timestamptz;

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
    -- Start grace once; do not push the deadline on every retry event.
    stripe_grace_expires_at = coalesce(
      stripe_grace_expires_at,
      timezone('utc', now()) + interval '7 days'
    ),
    updated_at = now()
  where user_id = p_user_id
    and plan in ('premium', 'pro', 'business');

  -- No matching paid row (already free / voluntary cancel): silent no-op.
end;
$$;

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
    stripe_grace_expires_at = null,
    updated_at = now()
  where user_id = p_user_id
    and stripe_subscription_id = sub_id;

  if not found then
    raise exception 'subscription mismatch or account not found';
  end if;
end;
$$;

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
    stripe_grace_expires_at = null,
    updated_at = now()
  where user_id = p_user_id;

  if not found then
    raise exception 'account not found';
  end if;
end;
$$;

-- Returns the number of subscriptions moved to free.
create or replace function public.expire_stripe_payment_graces()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  expired_count integer := 0;
begin
  update public.subscriptions
  set
    plan = 'free',
    source = 'stripe',
    stripe_customer_id = null,
    stripe_subscription_id = null,
    stripe_price_id = null,
    stripe_status = 'canceled',
    stripe_grace_expires_at = null,
    updated_at = now()
  where plan in ('premium', 'pro', 'business')
    and stripe_status in ('past_due', 'unpaid')
    and stripe_grace_expires_at is not null
    and stripe_grace_expires_at <= timezone('utc', now());

  get diagnostics expired_count = row_count;
  return expired_count;
end;
$$;

revoke all on function public.mark_stripe_past_due(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.apply_stripe_cancellation(uuid, text) from public, anon, authenticated;
revoke all on function public.apply_stripe_subscription(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.expire_stripe_payment_graces() from public, anon, authenticated;

grant execute on function public.mark_stripe_past_due(uuid, text, text, text) to service_role;
grant execute on function public.apply_stripe_cancellation(uuid, text) to service_role;
grant execute on function public.apply_stripe_subscription(uuid, text, text, text, text, text) to service_role;
grant execute on function public.expire_stripe_payment_graces() to service_role;

commit;
