# Soft-launch — dégel contrôlé + redeploy Production (SERVICE_ROLE)

**But :** injecter `SUPABASE_SERVICE_ROLE_KEY` dans le **runtime** Production sans Stripe Live, sans DNS, sans Wave B/C.  
**État observé (2026-12-16 ~23:00) :** gel ON · deploy `d3a3ea4` · SERVICE_ROLE **présent en env** mais **absent du runtime** (ajout après le deploy).  
**Interdit sans GO humain explicite :** redeploy, unfreeze permanent, Live, SMTP enable, DNS.

## Prérequis GO (checklist)

- [x] Wave A SQL Production appliquée + `wave_a_final` OK  
- [x] `SUPABASE_SERVICE_ROLE_KEY` présent (Secret, Production) — noms only  
- [x] `STRIPE_MODE` = `test` (valeur pull Production)  
- [ ] `STRIPE_SECRET_KEY` = `sk_test_…` (à confirmer via `/api/ops/stripe-env` **après** redeploy ; pull local peut être chiffré)  
- [x] Price IDs TEST présents : `STRIPE_PRICE_PREMIUM` / `PRO` / `BUSINESS` (Secrets Production)  
- [ ] Optionnel soft-launch : `STRIPE_WEBHOOK_SECRET` test endpoint (**bloqué** : Stripe Dashboard login/passkey)  
- [x] Code soft-launch Wave A–safe (RPC 4-arg : **ne pas** envoyer `p_establishment_id: null`) — local `prep/production-launch-prep`  
- [ ] Phrase humaine exacte : **« unfreeze and redeploy Production for soft-launch »**

## Procédure (opérateur)

### A — Avant dégel (readonly)

```powershell
npx --yes vercel@latest env ls production
# Attendu : SUPABASE_SERVICE_ROLE_KEY · STRIPE_MODE · STRIPE_* test prices
node scripts/soft-launch-readiness.mjs
```

Vercel → Project → Settings → **Build and Deployment** → Ignored Build Step  
Confirmé : Behavior = **Don’t build anything** · Command = `exit 0`.

### B — Dégel temporaire

1. Ignored Build Step → Behavior = **Automatic** (ou « Only build production »).  
2. Save.  
3. **Ne pas** laisser le gel levé après le redeploy voulu.

### C — Redeploy Production (une fois)

Option GUI (préférée) :

1. Deployments → ouvrir le déploiement Production actuel (`d3a3ea4` ou plus récent autorisé).  
2. **⋯ → Redeploy** (same commit OK si seul env a changé).  
3. Attendre Ready. Noter URL + commit.

Option CLI (si auth OK) :

```powershell
npx --yes vercel@latest redeploy --prod
# Ou promote d’un deploy Preview déjà validé — seulement si GO humain.
```

### D — Vérifs post-deploy (sans OpenAI payant, sans paiement réel)

```powershell
# HTTP kinds only (Bearer CRON — ne pas logger le secret)
curl -s -o NUL -w "%{http_code}" https://commercia-ai-one.vercel.app/api/ops/supabase-env
# Attendu sans Bearer : 401
# Avec Bearer CRON : 200 + admin.allowed true + usesProductionProject true (pas de clés)

curl -s -o NUL -w "%{http_code}" https://commercia-ai-one.vercel.app/api/ops/stripe-env
node scripts/soft-launch-readiness.mjs --base https://commercia-ai-one.vercel.app
```

Parcours manuel testeur :

1. `/inscription` → `/connexion` → `/dashboard`  
2. Outil Free **mode démo** si disponible (0 € OpenAI)  
3. Image/PLV : attendre 503 clair **uniquement** si SERVICE_ROLE encore KO ; sinon upload OK sans appeler Live Stripe  
4. Checkout Premium : doit ouvrir Stripe **TEST** Checkout (carte test `4242…`) — **pas** Live

### E — Regel immédiat

1. Ignored Build Step → **Don’t build anything** · `exit 0` · Save.  
2. Confirmer qu’un push ne déclenche plus de build Production.

## Rollback

- Vercel → Deployments → Promote previous Ready deployment.  
- Remettre gel **Don’t build anything**.  
- Ne pas toucher SQL Prod / DNS / Stripe Live.

## Hors scope soft-launch

Wave B/C · DNS apex · SMTP ON · `AUTH_RECOVERY_SENDS_ENABLED` · Shopify Live · `VIDEO_LIVE_ENABLED` · merge `main` sans review.
