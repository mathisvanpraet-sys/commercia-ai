# Production launch runbook

**Do not start until:** PR #1 merged by human **and** all BLOCKED items have owners.  
**Agent must not** deploy Prod / apply SQL Prod / enable Stripe Live / send real mail.

## Ordered operations

### A. Code merge (human)

1. Review [PR #1](https://github.com/mathisvanpraet-sys/commercia-ai/pull/1)
2. Merge **fast-forward only** into `main`
3. Confirm `main` SHA == former `stripe-test` tip
4. Keep Preview branch for smokes

### B. Backups

1. Supabase Production snapshot / confirm PITR
2. Export Vercel Production env **names** list
3. Note current Production deployment URL/SHA (rollback target)

### C. Supabase Production SQL

1. Follow `production-supabase-migrations.md` order
2. Verify after each step
3. **Skip** Shopify/video until later launch

### D. Auth + email

1. Follow `production-auth-email-checklist.md`
2. Site URL + redirects → `commercia-ai.com`
3. SMTP verified
4. Leave `AUTH_RECOVERY_SENDS_ENABLED` unset until smoke of confirm works

### E. Vercel Production env

1. Follow `production-env-checklist.md`
2. Add missing secrets (Live Stripe only when ready)
3. `NEXT_PUBLIC_SITE_URL=https://commercia-ai.com`
4. Do not copy Preview `sk_test_` / Preview Supabase into Prod

### F. Stripe Live (human)

1. Follow `production-stripe-live-checklist.md`
2. Create Live prices + webhook + Portal
3. Set Prod `STRIPE_MODE=live` + Live secrets/prices

### G. Legal

1. Complete `production-legal-checklist.md`
2. Remove draft language / placeholders

### H. Domain / SEO (human DNS)

1. Apex + www → Vercel Production
2. HTTPS certificates OK
3. www→apex (or reverse) redirect policy decided
4. Confirm `/robots.txt`, `/sitemap.xml`, OG image
5. **No DNS edits by agent**

### I. Deploy Production (human)

1. Deploy `main` to Vercel Production
2. Run `production-post-deploy-tests.md`
3. Enable `AUTH_RECOVERY_SENDS_ENABLED=1` only after Auth OK
4. Soft launch (limited users) before marketing push

### J. UX expectations (keep gated)

| Step | Expectation |
| --- | --- |
| Landing → signup → confirm → login | Works with Prod Auth |
| Dashboard / Instagram text | Works with OpenAI + quotas |
| Images / PLV | Premium+; Free blocked server-side |
| Billing | Live Checkout + Portal |
| Cancel / grace | Webhook + cron expire-graces |
| Shopify / Video | **Bientôt** — flags off |

## Dependencies map

`Merge` → `SQL` → `Auth SMTP/URLs` → `Vercel env` → `Stripe Live` → `Deploy` → `Post-deploy` → `Recovery flag` → `Marketing`
