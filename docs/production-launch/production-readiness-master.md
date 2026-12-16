# Production readiness — master tracker

**Generated:** 2026-12-16 · **Branch:** `stripe-test` (PR [#1](https://github.com/mathisvanpraet-sys/commercia-ai/pull/1))  
**Verdict:** **NOT READY** for commercial launch (PR code merge-ready; Production ops incomplete).

Status legend: `READY` | `BLOCKED` | `NEEDS HUMAN APPROVAL` | `NOT TESTED`

| Area | Status | Notes |
| --- | --- | --- |
| PR #1 code (stripe-test → main) | READY | 63+ commits FF, 306+ tests, 0 conflicts — human merge still required |
| Unit tests / build | READY | Re-verified green on stripe-test |
| Vercel Production env | BLOCKED | Missing service_role, CRON, webhook, prices, SITE_URL, MAIL_FROM, STRIPE_MODE |
| Supabase Production SQL | BLOCKED / NOT TESTED | Cannot query Prod; migrations prepared, not applied |
| Auth URLs + SMTP Prod | NEEDS HUMAN APPROVAL | Must configure before enabling recovery flag |
| AUTH_RECOVERY_SENDS_ENABLED Prod | BLOCKED | Flag required; leave unset until SMTP/URLs verified |
| Stripe Live catalog + webhook | NEEDS HUMAN APPROVAL | Do not create Live products/webhooks from agent |
| Legal pages | NEEDS HUMAN APPROVAL | Placeholders / drafts |
| Domain DNS / HTTPS | NOT TESTED | No DNS changes; code has robots/sitemap/OG |
| UX journey Preview | READY (Preview) | Validated on Preview; Prod path NOT TESTED |
| Shopify / Video | READY (gated) | Keep « Bientôt » — LIVE flags off |
| Security code gates | READY | Preview ops 404; Stripe Preview fail-closed |
| Monitoring / backups | NEEDS HUMAN APPROVAL | Vercel + Supabase dashboards |
| Deploy Production | BLOCKED | Forbidden until env+SQL+Auth+legal gates clear |
| Merge PR #1 | NEEDS HUMAN APPROVAL | Explicit human gate |

## Absolute limits (still in force)

- No merge to `main` without human approval of that merge.
- No Vercel Production deploy, no Supabase Production writes, no Stripe Live activation, no real emails/payments/DNS edits.

## Companion docs

1. `production-env-checklist.md`
2. `production-supabase-migrations.md`
3. `production-auth-email-checklist.md`
4. `production-stripe-live-checklist.md`
5. `production-legal-checklist.md`
6. `production-security-audit.md`
7. `production-launch-runbook.md`
8. `production-rollback-plan.md`
9. `production-post-deploy-tests.md`

## Post-merge controls (when human merges PR #1)

1. Confirm `main` tip equals former `stripe-test` tip (FF).
2. Do **not** auto-promote Vercel Production.
3. Keep Preview (`stripe-test`) for residual smoke.
4. Execute runbook sections in order; never skip Auth SMTP before recovery flag.
