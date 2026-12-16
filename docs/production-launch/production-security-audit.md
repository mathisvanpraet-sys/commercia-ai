# Security audit — Production readiness

**Status code gates:** `READY` · **Prod ops posture:** `BLOCKED` until env complete  
**Date:** 2026-12-16 · Branch tip includes recovery flag hardening

## AuthN / AuthZ

| Control | Finding |
| --- | --- |
| Session | Supabase SSR cookies; reset requires `getUser()` |
| Recovery | Implicit mailer; flag-gated; rate limited |
| Admin | `ADMIN_USER_IDS` + role checks |
| Org roles | Owner/admin/editor/viewer gates on Business routes |
| Cross-account | Webhook uses metadata user_id + admin client; image paths hardened |

## API protection

- Tool gates via `assertToolCallable` + plan quotas
- Free image → 403 before OpenAI
- PLV: image debit on save only
- IP rate limits on auth-sensitive routes
- Request guards / idempotency SQL (when migrated)

## Ops / admin routes

| Route | Production behavior |
| --- | --- |
| `/api/ops/preview-*` | 404 unless `VERCEL_ENV=preview` (+ Preview host) |
| `/api/ops/stripe-env`, `supabase-env` | CRON Bearer required |
| `preview-auth-sync-password` | Preview + CRON only |

## RLS / Storage

- Org tables: force RLS; service_role for writes
- Shopify: no anon/authenticated grants
- Images/videos: private buckets; path ownership checks in code
- **Prod:** confirm after SQL apply (`NOT TESTED` live)

## Secrets

- No secret files in PR diff (`.env.example` only)
- Never commit `preview-runtime.vars`
- Separate Preview TEST vs Prod LIVE Stripe

## Logging / monitoring / backup (human)

- [ ] Vercel logs + alerts
- [ ] Supabase logs / auth rate alerts
- [ ] Stripe webhook delivery dashboard
- [ ] OpenAI usage caps / budget alerts
- [ ] Supabase PITR / daily backups enabled
- [ ] Document restore owner + RTO

## Residual risks

1. Incomplete Prod env → silent 503s on billing/images
2. Host header / SITE_URL: set canonical `NEXT_PUBLIC_SITE_URL`; Supabase allowlist is final redirect control
3. Enabling recovery before SMTP → user-visible failures
