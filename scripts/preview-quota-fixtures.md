# Preview quota fixtures (isolated)

Target Auth/DB: **livffvwtlwlyrfqetbwz** only. Never Production (`syptbvgoahwbhxqotmdr`).

Blueprints live in `lib/testing/preview-quota-fixtures.ts`.

| Role | Plan / Stripe | Org | Purpose |
|---|---|---|---|
| `paused` | premium + `paused` | — | effective Free |
| `premium` | premium + `active` | — | Premium debit |
| `orgOwner` | business + `active` | owner / billing | shared pool |
| `orgEditor` | free | editor in owner org | shared debit |
| `orgOutsider` | free | none | foreign establishment denied |

## Provisioning (manual / future script — no auto Prod)

1. Create Auth users on Preview with emails `*@commercia-preview.test`.
2. Set `subscriptions.plan` / `stripe_status` accordingly (Preview SQL GO only).
3. Create org + establishment owned by `orgOwner`; add `orgEditor` as editor.
4. Store credentials in `%TEMP%\cmai-smoke-multi-creds.json` (never commit):

```json
{
  "free": { "email": "...", "password": "..." },
  "paused": { "email": "...", "password": "..." },
  "premium": { "email": "...", "password": "..." },
  "orgEditor": { "email": "...", "password": "..." },
  "other": { "email": "...", "password": "..." }
}
```

5. Run `node scripts/preview-functional-quota-smoke.mjs` against a Preview deployment that includes `rpcEstablishmentAware`.
