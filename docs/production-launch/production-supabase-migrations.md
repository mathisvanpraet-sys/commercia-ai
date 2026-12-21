# Supabase Production — migrations plan (DO NOT APPLY YET)

**Prod project ref:** `syptbvgoahwbhxqotmdr`  
**Preview project ref:** `livffvwtlwlyrfqetbwz`  
**Readonly audit Production:** 2026-12-16 (SQL Editor, live re-audit) — see `supabase/verify-prod-pre-migration-readonly.sql`  
**Readonly audit Preview:** 2026-12-21 — Preview only, no Production re-read in this pass  
**Execution dossier:** `production-migration-execution-dossier.md`

## Preview vs Production (2026-12-21)

| Environment | Ref | State |
| --- | --- | --- |
| Preview | `livffvwtlwlyrfqetbwz` | Wave A and Wave C present. B2, B3, H1, H2 **applied**. `record_image_creation(4)` absent; 5-arg and 6-arg present. H1 owner-only creations. H2 `token_hash` hidden from `authenticated`. FORCE RLS verified on creations, invitations, calendar, API guards, IP windows. |
| Production | `syptbvgoahwbhxqotmdr` | **Frozen.** Wave B, Wave C, H1, H2 **not applied**. No Production SQL, deploy, DNS, or Stripe LIVE in this pass. Last Production schema observation below remains the 2026-12-16 audit. |

Do not treat the 2026-12-16 Production table as a live 2026-12-21 re-audit. Do not apply Preview follow-ups on Production without a separate human GO.

## Observed Production state (readonly live 2026-12-16)

| Object | Present? |
| --- | --- |
| `public.subscriptions` | **yes** (8 cols — **no** `stripe_grace_expires_at`) |
| `public.stripe_events` | **yes** |
| `mark_stripe_past_due` | **yes** (legacy billing body — **no** grace) |
| `expire_stripe_payment_graces()` | **no** |
| `effective_subscription_plan` | **no** |
| `record_generation(4)` | **yes** |
| `record_generation(5)` / `record_image_*(5)` | **no** |
| `public.usage_media_months` | **no** |
| `image_plan_limit` | **no** |
| `tool_min_plan` / `creations` / `creations_tool_check` | **yes** |
| `public.api_rate_windows` (+ locks/idempotency/cost) | **no** |
| `public.marketing_calendars` (+ posts/campaigns) | **no** |
| `public.organizations` / members | **no** |
| `public.shopify_connections` | **no** |
| bucket `creation-images` / `creation-videos` | **no** |

**Implication:** skip `add-stripe-billing.sql`. Apply steps **1→10** (+ optional 11).  
**Preview (2026-12-21):** Wave A/B/C, B2, B3, H1 and H2 are present. See the Preview vs Production table above. Production remains frozen.

## Never apply on Production

| File | Why |
| --- | --- |
| `preview-auth.config.toml` | Preview Auth URLs only |
| `APPLY-PREVIEW-*.md` / `PREVIEW-APPLY-*.sql` | Operator checklists for Preview |
| `verify-*-preview*.sql` / `diagnose-*.sql` | Readonly/tools; some are Preview-labeled |
| `create-image-rpc-preview.sql` | Prefer `add-image-creation-rpc.sql` for Prod |
| `scripts/apply-preview-*.mjs` | Refuse Prod host, but never point at Prod |

## Recommended apply order (human — updated)

| # | File | Objective | Depends on | Code consumers | Risk | Pre-checks | Rollback |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | Snapshot / `pg_dump` | Backup (Free = **no** scheduled backups) | — | — | — | Dump file or Pro upgrade | Restore |
| ~~1~~ | ~~`add-stripe-billing.sql`~~ | ~~subscriptions + stripe_events~~ | — | — | — | **SKIP — already present** | — |
| 1 | `add-stripe-payment-grace.sql` | Grace column + mark/expire RPCs | `subscriptions` | `/api/billing/expire-graces`, Stripe webhook past_due | Medium | Confirm table exists | Reverse ALTER / drop new fns carefully |
| 2 | `harden-stripe-grace-entitlements.sql` | Entitlement fns | Grace applied | Billing entitlements | Low–Med | Grace applied | `CREATE OR REPLACE` prior |
| 3 | `harden-stripe-paused-entitlements-v1.sql` | paused → free | grace col | Plan gate | Low | Review paused semantics | OR REPLACE prior |
| 4 | `sync-plan-access-v2-lowlock.sql` **puis** reste de `sync-plan-access-v2.sql` (sans DROP/ADD CHECK) | Quota matrix + `usage_media_months` | Billing + entitlements | `app/api/generate`, plan-access | **Lower lock** (NOT VALID → VALIDATE) | Align `lib/billing/plan-access.ts` | Prior fn versions |
| 5 | `add-image-creation-rpc.sql` | Image debit 4-arg + `creation-images` | sync-plan-access-v2 | `app/api/media/image`, PLV | Medium | Bucket plan | Drop RPC / policies |
| 6 | `add-marketing-calendar.sql` | Calendar Pro | — | marketing routes | Low | — | Drop tables |
| 7 | `add-api-request-guards.sql` | DB rate/idempotency | — | API guards | Medium | Review large SQL | Drop tables |
| 8 | `add-organizations-v1.sql` | Business orgs | — | `app/api/org/*`, establishments | **High** | Business launch only | Prefer restore |
| 9 | **`add-org-shared-quotas-compat-v1.sql`** (pas le DROP brutal) | Shared org quotas ; **4-arg wrappers** → 5-arg | Orgs + image RPC | generate/image with org | Medium | Prefer after app sends `p_establishment_id` | Drop wrappers later |
| 10 | `fix-org-service-role-grants-v1.sql` | service_role grants | Orgs | Admin invites/bootstrap | Medium | Orgs + **SERVICE_ROLE env** | Revoke |
| 11 | `add-org-primary-unique-v1.sql` | Unique primary | Orgs | Establishments | **High if dupes** | duplicates query = 0 rows | Drop index |
| — | `add-shopify-*.sql` | Shopify | Orgs optional | `app/api/shopify/*` (gated) | Medium | **Defer** | Drop |
| — | `add-video-storage-v1.sql` | `creation-videos` | — | video routes (gated) | Medium | **Defer** | Drop |

## Code ↔ SQL dependency map (main)

| App surface | Requires DB object | Migration step |
| --- | --- | --- |
| Stripe webhook + grace cron | `subscriptions`, grace col, `expire_stripe_payment_graces` | 1–2 |
| Text generate debit (pre-org) | `record_generation(4)` | 2 |
| Text/image debit (post-org) | `record_*(5)` | 9 |
| Image / PLV save debit | `record_image_creation`, `creation-images` | 5 (+ 9) |
| Org invites/members | `organizations`, `organization_*` | 8–10 |
| Shopify APIs | `shopify_connections` | deferred |
| Video | video bucket | deferred |
| Admin client | `SUPABASE_SERVICE_ROLE_KEY` env (not SQL) | Vercel |

## Verification

```text
Before:  supabase/verify-prod-pre-migration-readonly.sql
After each step: supabase/verify-prod-post-steps-readonly.sql  (section stepN_*)
Anytime: supabase/verify-prod-schema-readonly.sql
Full runbook: docs/production-launch/production-migration-execution-dossier.md
```

Never `apply-preview-sql` against Prod.

## Preview follow-ups (not part of the Production GO)

These files stay Preview-only until a separate human Production order. They do not change Wave A `record_generation` / quotas.

Preview `livffvwtlwlyrfqetbwz` as of 2026-12-21 (readonly):

1. Wave B `add-api-request-guards.sql` (B2) and `add-ip-rate-windows-v1.sql` (B3): **applied**
2. Wave C organizations: **present**
3. `harden-creations-select-owner-v1.sql` (H1) then `harden-org-invitations-select-v1.sql` (H2): **applied**
4. Re-apply creations hardening if Wave C is replayed (it recreates org-member `creations_select`)
5. Image RPC checkpoint: `record_image_creation(4)` absent; 5-arg and 6-arg present. Do not recreate the 4-arg function.

Production `syptbvgoahwbhxqotmdr`: these follow-ups are **not applied**. Environment remains frozen.

Preview rollbacks: `rollback-ip-rate-windows-v1.sql`, `rollback-api-request-guards-v1.sql`, `rollback-harden-creations-select-owner-v1.sql`, `rollback-harden-org-invitations-select-v1.sql`.

Readonly checks: `verify-ip-rate-windows-readonly.sql`, `verify-harden-creations-invitations-readonly.sql`, `verify-preview-migration-inventory-readonly.sql`. Full Preview procedure: `preview-sql-apply-procedure.md`.
