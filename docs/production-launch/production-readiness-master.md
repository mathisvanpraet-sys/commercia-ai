# Production readiness — master tracker

**Updated:** 2026-12-16 23:10 · **Branch:** `prep/production-launch-prep`  
**Verdict:** Wave A SQL **DONE** · soft-launch testeurs **NOT READY** until prices TEST + authorized redeploy · commercial launch **NOT READY**.  
**Full audit:** `production-full-audit-2026-12-16.md` · **Soft-launch:** `soft-launch-checklist.md` + `soft-launch-unfreeze-redeploy.md`  
**Wave A:** applied on Production `syptbvgoahwbhxqotmdr` · `wave_a_final` GO.

Status legend: `READY` | `BLOCKED` | `NEEDS HUMAN APPROVAL` | `NOT TESTED`

| Area | Status | Notes |
| --- | --- | --- |
| Preview SQL rehearsal | READY | 10/10 functional SQL |
| Unit tests | READY | **309/309** on prep branch |
| Migration execution dossier | READY | Pre/post verify + ordered stop points |
| Prod schema readonly audit | READY | Billing only; gaps 1→10 (dossier) |
| Vercel Production env | READY (core) | **SERVICE_ROLE present** ; keep STRIPE_MODE=test |
| Supabase Production SQL apply | READY (Wave A) | Applied + verified ; **no** Wave B/C |
| Local backup dump | READY | 365667 o + restore isolé GO |
| Vercel active deploy vs new env | BLOCKED (runtime) | Deploy `d3a3ea4` precedes SERVICE_ROLE ; needs **authorized** redeploy |
| Soft-launch Stripe TEST prices | BLOCKED | Add `STRIPE_PRICE_*` test IDs (see stripe-test-prep) |
| Auth URLs Prod | READY (Phase A) | vercel.app ; Phase B after DNS |
| SMTP Prod | NEEDS HUMAN APPROVAL | Custom SMTP **OFF** |
| AUTH_RECOVERY_SENDS_ENABLED | BLOCKED | Unset (correct) |
| Stripe Live | NEEDS HUMAN APPROVAL | Keep test ; no Live |
| Legal pages | NEEDS HUMAN APPROVAL | Drafts / placeholders |
| Domain DNS / HTTPS | BLOCKED | Apex unresolved ; 0 Vercel custom domains |
| UX journey Preview | READY (Preview) | Prod cutover NOT TESTED |
| Shopify / Video | READY (gated) | LIVE flags off |
| Security code gates | READY | Preview ops 404 ; Stripe fail-closed |
| Monitoring / backups | READY (local) | Free = no native PITR |
| Deploy / unfreeze | BLOCKED | Forbidden until SQL+Auth+legal gates |
| Merge to `main` | NEEDS HUMAN APPROVAL | Explicit human gate |

## Absolute limits (still in force)

- No merge to `main` without human approval of that merge.
- No Vercel Production deploy, no Supabase Production writes, no Stripe Live, no real emails/payments/DNS edits.
- Do not lift Vercel freeze.

## Companion docs

1. `production-wave-a-execution-checklist.md` ← **Wave A day-of**
2. `production-full-audit-2026-12-16.md`
3. `production-migration-execution-dossier.md`
4. `production-blockers-status.md`
5. `production-env-checklist.md`
6. `production-auth-smtp-prep.md` / `production-dns-vercel-prep.md`
7. `production-stripe-live-checklist.md`
8. `production-sql-compat-analysis.md` / `production-rollback-plan.md`
9. `production-post-deploy-tests.md` / `production-legal-checklist.md`

## Next human gates (ordered)

1. ~~`pg_dump` Prod~~ **DONE**  
2. ~~Paste `SUPABASE_SERVICE_ROLE_KEY` Production~~ **DONE**  
3. Explicit order: **« apply Production SQL Wave A »** → `production-wave-a-execution-checklist.md` — **or refuse**  
4. Later: authorized redeploy (picks up SERVICE_ROLE) — separate  
5. DNS + SMTP + Phase B Auth — separate  
6. Unfreeze / Live Stripe / legal / merge `main` — separate  
