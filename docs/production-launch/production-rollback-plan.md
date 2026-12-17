# Production rollback plan

## Principles

- Prefer **redeploy previous Vercel Production deployment** over destructive DB resets.
- Prefer **disable payments** (`STRIPE_MODE`/remove Live key) over deleting customers.
- Never delete `stripe-test` history to “undo” a merge.

## Scenarios

### 1. Bad application build / runtime errors

1. Vercel → Production → Deployments → Promote last known-good SHA
2. Confirm env unchanged accidentally
3. Smoke: `/`, `/connexion`, `/api/billing/checkout` returns safe error if disabled

### 2. Bad merge on `main`

1. `git revert` of the merge commit (or redeploy pre-merge SHA)
2. Do **not** force-push unless owner explicitly orders it
3. Re-open fix branch from `stripe-test` / hotfix

### 3. Bad SQL migration

1. Stop deploys that depend on new schema  
2. **Supabase Free (Production actuelle) : pas de PITR / pas de backups Dashboard planifiés.**  
   Rollback = dump logique local pré-migration  
   (`%USERPROFILE%\.commercia-local-backups\prod-syptbvgoahwbhxqotmdr-*.dump`)  
   + restore isolé / projet neuf / rejeu OR REPLACE selon le step (voir Wave A checklist §7).  
   Ne pas compter sur « Restore snapshot / PITR » tant que le projet reste Free.  
3. Si un jour le projet passe Pro+ avec PITR : snapshot Dashboard devient une option *en plus* du dump.  
4. Re-apply only verified migrations after restore  
5. Document which step failed in master tracker

### 4. Stripe Live misconfiguration

1. Remove or rotate Live webhook endpoint
2. Set Production Stripe client fail-closed (unset Live key or mode mismatch → 503)
3. Message users via status page / email if charges occurred (human)

### 5. Auth / email outage

1. Ensure `AUTH_RECOVERY_SENDS_ENABLED` unset or `0` to stop recovery spam/errors
2. Fix SMTP / redirect allowlist
3. Re-enable flag after probe

## Evidence to keep

- Deployment SHA before/after
- Migration step number
- Stripe webhook delivery logs (ids only)
- Incident timeline
