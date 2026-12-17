# Demo quota — SQL follow-up (NEEDS APPROVAL)

**Status:** App-layer fix already shipped in code (`shouldConsumeGenerationQuota` + generate/avis/calendrier skip RPC on demo).

## Problem (historical)

`record_generation` / `record_image_creation` always increment monthly counters even when `p_demo = true`. Demo placeholders were therefore able to burn Free (and paid) text quotas.

## App fix (done, no SQL)

Routes no longer call recording RPCs when `mode === "demo"` (or force-demo). Quotas returned unchanged. Admin test mode still always debits.

## SQL hardening in A2 script (do NOT run without distinct GO)

`supabase/harden-stripe-grace-entitlements.sql` now **rejects** `p_demo = true`
(`demo generations must not use record_generation`) and inserts live rows with
`demo = false` only. Until this script is re-applied on a project, live DB RPCs
may still debit on `p_demo` — app routes already skip the RPC for demo.

1. Preview first (`livffvwtlwlyrfqetbwz`) with explicit SQL GO.
2. Confirm app demos still use `saveDemoCreation` (no RPC).
3. Re-run Wave A / org shared-quota compat wrappers so overload signatures stay aligned.
4. Only after Preview verification, request Production SQL GO.

## Explicit non-actions

- No Production SQL in this mission.
- No change to Stripe TEST soft-launch.
