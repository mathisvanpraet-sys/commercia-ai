# Demo quota — SQL follow-up (NEEDS APPROVAL)

**Status:** App-layer fix already shipped in code (`shouldConsumeGenerationQuota` + generate/avis/calendrier skip RPC on demo).

## Problem (historical)

`record_generation` / `record_image_creation` always increment monthly counters even when `p_demo = true`. Demo placeholders were therefore able to burn Free (and paid) text quotas.

## App fix (done, no SQL)

Routes no longer call recording RPCs when `mode === "demo"` (or force-demo). Quotas returned unchanged. Admin test mode still always debits.

## Optional SQL hardening (do NOT run without distinct GO)

If you want defense-in-depth so any future caller of `record_generation(..., p_demo := true)` cannot debit:

1. Preview first (`livffvwtlwlyrfqetbwz`).
2. Branch early in `record_generation` / image / video RPCs:
   - when `coalesce(p_demo, false) is true`, insert creation with `demo = true` **without** incrementing `usage_months` (or skip insert and return current used/limit/remaining).
3. Re-run Wave A / org shared-quota compat wrappers so overload signatures stay aligned.
4. Only after Preview verification, request Production SQL GO.

## Explicit non-actions

- No Production SQL in this mission.
- No change to Stripe TEST soft-launch.
