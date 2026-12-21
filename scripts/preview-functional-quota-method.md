# Preview — méthode sûre de rejeu fonctionnel (quotas / plans)

Cible uniquement **Preview** `livffvwtlwlyrfqetbwz` via un déploiement Vercel Preview (branche `stripe-test` / prep).  
**Interdit** : Production `syptbvgoahwbhxqotmdr`, secrets Prod, Stripe LIVE, SQL non autorisé, affichage de mots de passe / clés.

## Prérequis

1. Déploiement Preview joignable (`PREVIEW_DEPLOYMENT_URL` ou URL Vercel Preview connue).
2. Comptes **Preview-only** (créés sur Preview Auth), jamais des identifiants Production :
   - `demo` / anonyme : parcours sans compte ou compte sans `consumeQuota`
   - `free` : abonnement `plan=free`, status hors paid
   - `paused` : `plan=premium` + `stripe_status=paused` (doit résoudre Free)
   - `premium` : `plan=premium` + `stripe_status=active`
   - paire isolation : user A et user B distincts
3. Variables locales préfixées `PREVIEW_*` uniquement (jamais coller une clé Prod).  
   Le script `scripts/preview-functional-quota-smoke.mjs` refuse tout host hors Preview.

## Scénarios (attendu)

| # | Cas | Action | Attendu |
|---|-----|--------|---------|
| 1 | Démo | `PATCH /api/account` `{mode:"demo"}` puis `POST /api/generate` | `demo:true`, `used` inchangé |
| 2 | Free réel | `PATCH` `{mode:"live"}` puis generate Free | débit `used` +1 (RPC `p_demo:false`) |
| 3 | Isolation | user A génère ; user B lit account / creations | B ne voit pas le contenu A ; quotas B inchangés |
| 4 | Paused → Free | login compte paused ; account + outil Premium | `effectivePlan`/account = free ; outil Premium refusé |
| 5 | Premium actif | login premium active | account = premium ; outil Premium OK ; débit normal |

## Procédure recommandée (sans SQL)

1. `node scripts/preview-functional-quota-smoke.mjs` avec :
   - `PREVIEW_DEPLOYMENT_URL`
   - credentials Preview via fichier temporaire hors repo (ex. `%TEMP%\cmai-preview-e2e-creds.json`) — **ne pas committer**
2. Relire le JSON de rapport (`pass`/`fail` par cas). Aucune clé n’est loggée.
3. Si un cas échoue après A2/A3 : noter `plan`/`used`/`status` HTTP uniquement.

## Procédure SQL (optionnelle, GO distinct)

Readonly uniquement tant qu’aucun GO d’écriture :

- `supabase/verify-preview-org-rg5-idor-readonly.sql` — présence rejet demo + IDOR org
- Ne pas rejouer `validate-preview-functional-v1.sql` sans GO (écrit des fixtures Preview)

## Correctif en attente (ne pas appliquer sans GO SQL)

Fichier : `supabase/proposal-preview-org-rg5-demo-and-idor-v1.sql`

- Aligne `record_generation(5)` sur le rejet demo A2
- Restaure l’exception org sur `effective_subscription_plan` (membres → `billing_user_id`)
