# Soft-launch testeurs — checklist opérationnelle

**Objectif :** premiers testeurs sur `commercia-ai-one.vercel.app`, **sans** paiement Live ni domaine custom.  
**SQL :** Wave A déjà appliquée — **aucune** migration supplémentaire dans cette phase.  
**Backup local code :** `%USERPROFILE%\.commercia-local-backups\soft-launch-prep-*`

## Bloquants restants (faits)

| # | Item | Action |
| --- | --- | --- |
| 1 | SERVICE_ROLE runtime | Redeploy `dpl_Faoz…` Ready (`d3a3ea4`) + regel OK — **ops Bearer encore bloqué** (secrets Sensitive + passkey) ; checkout unauth encore 503 1er gate |
| 2 | `STRIPE_PRICE_*` TEST | **FAIT** (Production Secrets) |
| 3 | Webhook TEST | `STRIPE_WEBHOOK_SECRET` **absent** Prod — Stripe Dashboard login/passkey |
| 4 | Code Wave A RPC | `main` `d3a3ea4` déployé (4-arg–safe) |

## Déjà GO

- Wave A DB (grace, fail-closed, images RPC, bucket privé)  
- Pages publiques inscription/connexion/tarifs/légal drafts  
- Gel Vercel **Don’t build anything**  
- Stripe Live **off** · recovery flag **unset** · Shopify/vidéo **off**  
- Resend domain verified (SMTP Auth **pas encore** activé — correct)

## Programme premiers testeurs

Pack complet (parcours, guide, suivi retours, limites) :  
→ [`docs/testers/README.md`](../testers/README.md)

## Parcours testeur (après redeploy + prices)

1. Inscription → connexion → dashboard  
2. Génération texte Free (préférer démo / ne pas brûler OpenAI sans besoin)  
3. Quota usage visible  
4. Image/PLV : Premium requis + SERVICE_ROLE runtime  
5. Checkout TEST carte `4242…` — aucun Live  

## Emails

- Ne pas activer SMTP custom ni `AUTH_RECOVERY_SENDS_ENABLED` sans ordre séparé.  
- Prep : `production-auth-smtp-prep.md`.

## Commandes locales

```powershell
node scripts/soft-launch-readiness.mjs
npm test
```
