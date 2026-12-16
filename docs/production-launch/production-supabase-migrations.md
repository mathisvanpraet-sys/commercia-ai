# Supabase Production — migrations plan (DO NOT APPLY YET)

**Prod project ref:** `syptbvgoahwbhxqotmdr`  
**Preview project ref:** `livffvwtlwlyrfqetbwz`  
**Status:** `NOT TESTED` against Production (agent must not query/apply Prod).

Assume Production may still be near the pre–stripe-test schema (`main` era). Treat every apply as a human Dashboard SQL Editor action after backup.

## Never apply on Production

| File | Why |
| --- | --- |
| `preview-auth.config.toml` | Preview Auth URLs only |
| `APPLY-PREVIEW-*.md` / `PREVIEW-APPLY-*.sql` | Operator checklists for Preview |
| `verify-*-preview*.sql` / `diagnose-*.sql` | Readonly/tools; some are Preview-labeled |
| `create-image-rpc-preview.sql` | Preview variant — prefer `add-image-creation-rpc.sql` for Prod |
| `scripts/apply-preview-*.mjs` | Refuse Prod host, but never point at Prod |

## Recommended apply order (human)

| # | File | Objective | Tables / objects | Risk | Pre-checks | Rollback |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | Snapshot | Backup | — | — | Supabase backup / PITR | Restore snapshot |
| 1 | `add-stripe-billing.sql` | Subscriptions + stripe_events | billing tables | Medium | Confirm no conflicting tables | Drop new tables (destructive) |
| 2 | `add-stripe-payment-grace.sql` | Grace columns / logic | subscriptions | Medium | Billing present | Reverse ALTER carefully |
| 3 | `harden-stripe-grace-entitlements.sql` | Entitlement functions | RPCs | Low–Med | Grace applied | OR REPLACE prior fn |
| 4 | `harden-stripe-paused-entitlements-v1.sql` | paused → free | `effective_subscription_plan` | Low | Review paused semantics | OR REPLACE prior |
| 5 | `sync-plan-access-v2.sql` | Quota matrix sync | RPCs / quotas | Medium | Align with `plan-access.ts` | Prior function versions |
| 6 | `add-image-creation-rpc.sql` | Image debit + storage hooks | RPCs, bucket policies | Medium | Storage bucket plan | Drop RPC / policies |
| 7 | `add-marketing-calendar.sql` | Calendar Pro | calendar tables | Low | — | Drop tables |
| 8 | `add-api-request-guards.sql` | DB rate/idempotency | guard tables | Medium | Large SQL — review | Drop tables |
| 9 | `add-organizations-v1.sql` | Business orgs | orgs, members, invites, establishments | **High** | Only if Business launch | Complex — prefer restore |
| 10 | `add-org-shared-quotas-v1.sql` | Shared org quotas | RPCs | High | Orgs present | Restore |
| 11 | `fix-org-service-role-grants-v1.sql` | service_role grants | grants | Medium | Orgs | Revoke grants |
| 12 | `add-org-primary-unique-v1.sql` | Unique primary establishment | index | **High if dupes** | Run verify-org-primary-duplicates | Drop index |
| — | `add-shopify-*.sql` | Shopify | connections/log | Medium | **Defer** (gated) | Drop tables |
| — | `add-video-storage-v1.sql` | `creation-videos` bucket | storage | Medium | **Defer** | Drop policies/bucket |

## RLS / Storage / RPC focus

- **RLS:** org tables force RLS; Shopify revoke anon/authenticated; video bucket private select/delete own, no authenticated insert.
- **Buckets:** `creation-images` (images RPC path); `creation-videos` optional later.
- **Quotas:** `record_generation`, `record_image_creation`, org shared variants — must match app.
- **Images/PLV:** image debit on save; PLV background must not debit (code already gates).

## Verification after each apply (human, readonly)

- `\dt` / `to_regclass` / `to_regprocedure` for expected objects.
- Spot-check RLS enabled + forced where documented.
- No agent `apply-preview-sql` against Prod.
