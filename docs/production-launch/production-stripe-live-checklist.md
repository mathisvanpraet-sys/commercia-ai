# Stripe Live — preparation checklist (DO NOT ACTIVATE)

**Status:** `NEEDS HUMAN APPROVAL`  
Agent must not create Live products, webhooks, or charges.

## TEST vs LIVE

| Item | Preview / TEST | Production / LIVE |
| --- | --- | --- |
| Secret | `sk_test_…` | `sk_live_…` |
| `STRIPE_MODE` | `test` (forced on Preview) | `live` |
| Webhook secret | Test endpoint `whsec_…` | Live endpoint `whsec_…` |
| Price IDs | Test `price_…` | **Different** Live `price_…` |
| Customer Portal | Test Dashboard | Live Dashboard enabled |

Preview code refuses `sk_live_` when `VERCEL_ENV=preview`.

## Human setup (Live Dashboard)

### Products / Prices

- [ ] Product(s) for Commercia AI subscriptions
- [ ] Recurring prices: **Premium**, **Pro**, **Business** (amounts match `/tarifs`)
- [ ] Copy Live Price IDs into Vercel Production `STRIPE_PRICE_*` (three distinct IDs)

### Checkout / Portal

- [ ] Checkout Sessions via existing `/api/billing/checkout` (no custom Hosted Page required)
- [ ] Customer Portal enabled (payment method, cancel) for `/api/billing/portal`
- [ ] Success/cancel URLs resolve via `NEXT_PUBLIC_SITE_URL`

### Webhooks (Live)

- [ ] Endpoint: `https://commercia-ai.com/api/billing/webhook`
- [ ] Events at minimum:
  - `checkout.session.completed`
  - `invoice.paid`
  - `invoice.payment_failed`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
- [ ] Signing secret → `STRIPE_WEBHOOK_SECRET` Production
- [ ] Verify `constructEvent` + `rejectLivemodeMismatch` with Live `livemode=true`

### Business rules (already in code — verify after go-live)

| Behavior | Expected |
| --- | --- |
| Double subscription | Checkout should portal/block when already paid |
| Payment failed | Grace window (~7 days) then Free |
| Cancel / deleted | Return Free |
| Paused | Treated as Free entitlements (if migration applied) |
| Duplicate events | `claimStripeEvent` idempotency |
| Quotas | From `plan-access` + RPC after SQL |

## Explicit non-actions

- [ ] Do not flip Live until env+SQL+Auth ready
- [ ] Do not reuse Preview Test Price IDs on Production
- [ ] Do not process real cards during prep
