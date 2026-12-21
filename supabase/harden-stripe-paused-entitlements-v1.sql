-- Fail-closed entitlements helper: Stripe paused / canceled / incomplete_expired → free.
-- READ/WRITE migration (function replace only — no DROP TABLE / DELETE / TRUNCATE).
-- Idempotent: create or replace.
--
-- IMPACTS:
--   - Replaces public.effective_subscription_plan (+ optional audit helpers).
--   - Does not mutate subscriptions rows.
--   - Paid users with stripe_status in (paused, canceled, incomplete_expired)
--     now resolve to 'free' for quotas/RPC (defense in depth vs lagging plan column).
--   - past_due/unpaid + grace behaviour unchanged.
--
-- TARGET: apply on the intended Supabase project only (Preview first, then Production).
-- Production (syptbvgoahwbhxqotmdr): Wave A step A3 — only with explicit human GO.
-- Preview (livffvwtlwlyrfqetbwz): safe rehearsal target.
-- Operator MUST confirm the SQL Editor project badge before Run.

create or replace function public.effective_subscription_plan(p_user_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  row_plan text;
  row_status text;
  row_grace timestamptz;
begin
  -- IDOR guard: authenticated callers may not resolve arbitrary users' plans.
  -- Exceptions:
  --   - auth.uid() null (service_role / nested ops)
  --   - p_user_id = auth.uid()
  --   - caller is org member and p_user_id is that org's billing_user_id
  --     (required by record_generation 5-arg shared quotas)
  if auth.uid() is not null and p_user_id is distinct from auth.uid() then
    if to_regclass('public.organization_members') is null
       or to_regclass('public.organizations') is null
       or not exists (
         select 1
         from public.organization_members m
         join public.organizations o on o.id = m.organization_id
         where m.user_id = auth.uid()
           and o.billing_user_id = p_user_id
       ) then
      raise exception 'forbidden';
    end if;
  end if;

  select s.plan, s.stripe_status, s.stripe_grace_expires_at
    into row_plan, row_status, row_grace
  from public.subscriptions s
  where s.user_id = p_user_id;

  if row_plan is null then
    return null;
  end if;

  -- Fail closed: paused / canceled / incomplete_expired never keep paid rights.
  if row_plan in ('premium', 'pro', 'business')
     and coalesce(row_status, '') in ('paused', 'canceled', 'incomplete_expired') then
    return 'free';
  end if;

  if row_plan in ('premium', 'pro', 'business')
     and coalesce(row_status, '') in ('past_due', 'unpaid') then
    if row_grace is null or row_grace <= timezone('utc', now()) then
      return 'free';
    end if;
  end if;

  return row_plan;
end;
$$;

revoke all on function public.effective_subscription_plan(uuid) from public, anon, authenticated;
grant execute on function public.effective_subscription_plan(uuid) to authenticated, service_role;

-- Ensure service_role can read billing tables for Preview ops/audit (no writes).
grant select on table public.subscriptions to service_role;
grant select on table public.stripe_events to service_role;

-- Readonly audit helper (Preview ops). Returns one subscription row as jsonb.
create or replace function public.audit_stripe_subscription_row(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  payload jsonb;
begin
  select jsonb_build_object(
    'user_id', s.user_id,
    'plan', s.plan,
    'stripe_status', s.stripe_status,
    'sub_id_cleared', s.stripe_subscription_id is null,
    'customer_cleared', s.stripe_customer_id is null,
    'stripe_grace_expires_at', s.stripe_grace_expires_at,
    'updated_at', s.updated_at
  )
  into payload
  from public.subscriptions s
  where s.user_id = p_user_id;

  return payload;
end;
$$;

revoke all on function public.audit_stripe_subscription_row(uuid) from public, anon, authenticated;
grant execute on function public.audit_stripe_subscription_row(uuid) to service_role;

-- Readonly recent stripe_events (claimed_at column).
create or replace function public.audit_stripe_events_recent(p_limit int default 25)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  payload jsonb;
  lim int := greatest(1, least(coalesce(p_limit, 25), 100));
begin
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  into payload
  from (
    select event_id, event_type, claimed_at
    from public.stripe_events
    order by claimed_at desc
    limit lim
  ) t;

  return payload;
end;
$$;

revoke all on function public.audit_stripe_events_recent(int) from public, anon, authenticated;
grant execute on function public.audit_stripe_events_recent(int) to service_role;
