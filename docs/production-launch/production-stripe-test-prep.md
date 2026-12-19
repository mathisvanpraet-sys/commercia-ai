# Stripe TEST — plan de validation (aucun paiement Live)

**Status:** READY to run on **Preview** when needed · **DO NOT** flip Live  
**Updated:** 2026-12-16 22:20

## Rules

- Keep Production `STRIPE_MODE=test` until Live gate.
- No `sk_live_`, no Live webhook, no real charges.
- Prefer Preview deployment + Test keys.

## Prepared scripts (repo)

| Script | Purpose |
| --- | --- |
| `scripts/verify-preview-stripe-build.mjs` | Fail-closed if Live secret on Preview |
| `scripts/tmp-stripe-audit-http.mjs` | HTTP checkout/portal/auth probes |
| `scripts/tmp-stripe-cross-user-audit.mjs` | Cross-user billing security |
| `scripts/tmp-stripe-grace-test-prep.mjs` | Grace path prep (Preview) |
| `scripts/classify-process-stripe-env.mjs` | Kind-only env classification |
| `docs/.../production-stripe-live-checklist.md` | Live gate (separate, blocked) |

## Suggested TEST sequence (no Live)

1. Confirm Preview env : `secretKind=sk_test`, mode test.  
2. Run HTTP audit against Preview URL (SSO/bypass as documented).  
3. Login test user → checkout Premium → expect Checkout Test URL or portal if already subscribed.  
4. Cross-user : second account cannot hijack customer.  
5. Webhook Test endpoint : signed synthetic / Dashboard resend — idempotency.  
6. **Stop** — do not create Live products/prices/webhooks.

## Production (frozen) — soft-launch TEST billing

| Item | Note |
| --- | --- |
| `STRIPE_SECRET_KEY` | Present (Secret) — must remain `sk_test_…` (kinds via ops/classify) |
| `STRIPE_MODE` | Must equal **`test`** (value check, not mere presence) |
| `STRIPE_PRICE_PREMIUM` / `PRO` / `BUSINESS` | **Required for soft-launch TEST checkout** — currently often **absent** → API 503 « tarifs non configurés » |
| `STRIPE_WEBHOOK_SECRET` | Recommended for TEST webhook endpoint (not Live) so plan upgrades persist after Checkout |
| Live keys / Live prices | **Forbidden** |

### Ajouter les Price IDs TEST (humain, Dashboard Stripe Test mode)

1. Stripe Dashboard → **Test mode ON**.  
2. Products → créer (ou réutiliser) Premium / Pro / Business → copier `price_…`.  
3. Vercel → Project → Settings → Environment Variables → Production only :  
   - `STRIPE_PRICE_PREMIUM` = `price_…`  
   - `STRIPE_PRICE_PRO` = `price_…`  
   - `STRIPE_PRICE_BUSINESS` = `price_…`  
4. Ne jamais coller de valeurs dans le chat / Git.  
5. Vérifier : `node scripts/soft-launch-readiness.mjs` → `stripeTestPrices.*.present=true`.  
6. Effective après **redeploy** autorisé (voir `soft-launch-unfreeze-redeploy.md`).

## Sign-off

| Check | Result |
| --- | --- |
| No Live activation by agent | PASS |
| TEST plan documented | PASS |
| Live checklist still NEEDS HUMAN | PASS |
