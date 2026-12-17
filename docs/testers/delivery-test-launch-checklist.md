# Checklist livraison — lancement test (Publications + Free UX)

**Branche :** `prep/delivery-test-launch-20261217`  
**Périmètre :** Publications listé, nav, header mobile, a11y contact/skip, historique démo, CTA Free → `/inscription`.  
**Hors scope :** SQL Prod, DNS, Stripe Live, SMTP ON, dégel sans phrase humaine.

## Avant livrer (humain)

1. Confirmer gel Vercel Production = **Don’t build anything** / Ignored Build Step exit 0.
2. Relire le diff du commit de livraison (pas de secrets, pas de `tmp-*` ops).
3. Phrase explicite **unfreeze + redeploy** (Preview d’abord recommandé, puis Production soft-launch).

## Déploiement recommandé

1. **Preview** : push branche → laisser Vercel Preview builder (SSO OK).
2. Smoke Preview (`vercel curl` ou SSO) :
   - `/outils/publications` (pas « introuvable »)
   - Header ≤375px : logo + Menu (pas de chevauchement Connexion)
   - Free démo IG/FB/Publications/Descriptions · `persisted:true` · crédits inchangés
   - Logout / relogin · isolation 2 users
3. **Production** (seulement après GO unfreeze) :
   - Unfreeze temporaire
   - Redeploy commit de livraison (ou merge PR → `main` puis deploy)
   - Re-geler immédiatement
4. GRANT creations `service_role` SELECT+INSERT : déjà fait sur Preview — re-vérifier via
   `supabase/verify-creations-grants-preview-readonly.sql` avant smoke `persisted:true`.
   **Prod SQL** = GO séparé si historique démo requis.

## Retour arrière

1. Redeploy le commit Production précédent connu (ex. tip `main` / deploy Ready avant livraison).
2. Re-geler si dégelé.
3. Ne pas revert SQL Preview GRANT (idempotent / sans danger).
4. Si merge `main` : `git revert <hash>` + redeploy (humain).

## Ne pas faire

- Dégel sans phrase · deploy « en silence » · Stripe Live · SMTP Prod · e-mails clients · supprimer stashes / projet orphelin.
