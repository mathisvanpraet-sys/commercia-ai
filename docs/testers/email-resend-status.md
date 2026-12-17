# État Resend / SMTP Auth — soft-launch testeurs

**Date audit :** 2026-12-17  
**Règle :** aucune valeur secrète affichée ; aucun e-mail client envoyé depuis cet audit.

## Synthèse

| Élément | État | Impact testeurs |
| --- | --- | --- |
| Domaine Resend `commercia-ai.com` | Vérifié (docs ops) | Prêt pour SMTP custom |
| Custom SMTP Supabase Prod | **OFF** (volontaire) | Auth utilise le mailer Supabase par défaut |
| `AUTH_RECOVERY_SENDS_ENABLED` Prod | **unset** | Mot de passe oublié → **503** attendu |
| Confirmation d’inscription | Via Supabase Auth (Confirm email ON) | Peut arriver ; spam possible |
| E-mails « bienvenue » app | Pas de mailer marketing Resend dédié au signup | Ne pas attendre un welcome marketing |
| App `MAIL_FROM` / `RESEND_API_KEY` | Noms présents côté Prod (checklist) | Contact / app mail post-SMTP |

## Comportements API

- `POST /api/auth/register` → `confirmationRequired: true` si pas de session (Confirm email).
- `POST /api/auth/verification` → renvoi confirmation (anti-énumération si non connecté).
- `POST /api/auth/forgot` → bloqué tant que `AUTH_RECOVERY_SENDS_ENABLED` ≠ 1.

## Test d’envoi contrôlé (préparé, **non exécuté** sans GO)

1. Adresse **uniquement** : boîte jetable / inbox interne du propriétaire (jamais un commerçant).
2. Prérequis : SMTP Resend ON sur Supabase **Preview** d’abord, redirect URLs OK.
3. Ensuite seulement : `AUTH_RECOVERY_SENDS_ENABLED=1` sur Preview.
4. Script existant : `scripts/preview-auth-email-real-test.mjs` (si présent) ou flux manuel inscription → vérifier réception.
5. Prod : **interdit** d’activer SMTP / recovery flag sans GO + dégel + redeploy.

## Message testeurs

> La confirmation d’e-mail peut être demandée. Le « mot de passe oublié » peut être temporairement indisponible pendant le soft-launch — ce n’est pas un bug de votre boîte.
