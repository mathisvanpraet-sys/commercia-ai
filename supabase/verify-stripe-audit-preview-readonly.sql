-- READ-ONLY — Preview only (livffvwtlwlyrfqetbwz). NEVER run against Production.
-- Stripe audit verification. No writes / no deletes.

-- A) Disposable Premium audit user (post-cancel expect free)
select
  user_id,
  plan,
  stripe_status,
  stripe_subscription_id is null as sub_id_cleared,
  stripe_customer_id is null as customer_cleared,
  stripe_grace_expires_at,
  updated_at
from public.subscriptions
where user_id = '790dbf32-fde6-49fd-8252-567b465100c7';

-- B) Effective plan RPC (must be free after cancel / paused defense)
select
  public.effective_subscription_plan('790dbf32-fde6-49fd-8252-567b465100c7'::uuid)
    as effective_plan;

-- C) Recent stripe_events (idempotency journal; column is claimed_at)
select event_id, event_type, claimed_at
from public.stripe_events
order by claimed_at desc
limit 25;

-- C2) Prefer RPC helpers when harden-stripe-paused-entitlements-v1.sql is applied
select public.audit_stripe_subscription_row('790dbf32-fde6-49fd-8252-567b465100c7'::uuid) as audit_sub;
select public.audit_stripe_events_recent(25) as audit_events;

-- D) Duplicate event_id must not exist (unique claim)
select event_id, count(*) as n
from public.stripe_events
group by event_id
having count(*) > 1;

-- E) Expect:
--   A: plan=free, stripe_status=canceled (or equivalent), grace null
--   B: effective_plan=free
--   C: includes customer.subscription.deleted (evt_1Umybp… if retained)
--   D: zero rows
