# Corriger STRIPE_SECRET_KEY Preview (sk_live_ → sk_test_)

**Ne touchez jamais aux variables Environment = Production.**

## Cause typique

Sur Vercel, Preview peut conserver `sk_live_` si :

1. Une ligne `STRIPE_SECRET_KEY` est scopée **Preview** (ou **All Environments**) avec une valeur Live.
2. Une autre ligne Production a `sk_test_` (inversé) — d’où l’impression que « Production est test » et « Preview est live ».
3. Un filtre **Git Branch** sur `stripe-test` pointe encore vers Live.
4. Après édition, le **déploiement existant** n’a pas été **Redeploy** (les env ne se mettent pas à jour sur un déploiement déjà buildé).
5. Une intégration Marketplace Stripe a réinjecté des clés Live sur Preview.

Le code refuse volontairement `sk_live_` quand `VERCEL_ENV=preview` (`createStripeClient` → null → Checkout 503).

## Manipulations exactes (Dashboard Vercel)

1. Ouvrir le projet Commercia AI sur Vercel.
2. **Settings → Environment Variables**.
3. Filtrer `STRIPE_`.
4. Pour **chaque** ligne `STRIPE_SECRET_KEY` / `STRIPE_MODE` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_*` :
   - Lire la colonne **Environment** (Production / Preview / Development).
   - Lire **Git Branch** s’il y en a une.
   - **Ne pas modifier** les lignes Environment = **Production**.
5. Ligne(s) **Preview** (ou All Environments si c’est la source Preview) :
   - `STRIPE_SECRET_KEY` → valeur **Stripe Dashboard → mode Test** → Developers → API keys → Secret key (`sk_test_…`).
   - `STRIPE_MODE` → `test` (ou supprimer la variable Preview si elle vaut `live`).
   - `STRIPE_WEBHOOK_SECRET` → endpoint webhook **Test** pointant vers  
     `https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app/api/billing/webhook`  
     (signing secret `whsec_…` Test).
   - `STRIPE_PRICE_*` → Price IDs du catalogue **Test** (ne pas changer les montants produits ; seulement s’assurer que les IDs sont TEST).
6. S’il existe **deux** `STRIPE_SECRET_KEY` Preview (doublon / branche) : supprimer ou corriger celle qui injecte Live sur Preview uniquement — **pas** Production.
7. **Deployments** → déploiement `stripe-test` → **⋯ → Redeploy** (cocher « Use existing Build Cache » OK). Un simple refresh ne suffit pas.
8. Après déploiement Ready :  
   `GET /api/ops/stripe-env` avec `Authorization: Bearer <CRON_SECRET>`  
   Attendu : `secretKind: "sk_test"`, `clientReady: true`, `previewSafeForTestCheckout: true`, `risk: "ok_test"`.

## Interdit

- Éditer / supprimer les variables Production.
- Coller des clés dans le chat ou Git.
- Mettre `STRIPE_MODE=live` sur Preview.
- Contourner le fail-closed en acceptant `sk_live_` sur Preview.
