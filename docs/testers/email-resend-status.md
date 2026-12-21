# État Resend / SMTP Auth — soft-launch testeurs

**Date audit :** 2026-12-18  
**Périmètre :** Preview `livffvwtlwlyrfqetbwz`  
**Règle :** aucune valeur secrète affichée ; aucun e-mail commerçant envoyé.

## Synthèse Preview

| Élément | État | Impact testeurs |
| --- | --- | --- |
| Custom SMTP Preview | **ON** (Resend, port 465) | Confirmation et reset partent de `Commercia AI <noreply@commercia-ai.com>` |
| Confirm email | ON | Inscription exige le clic e-mail |
| `AUTH_RECOVERY_SENDS_ENABLED` Preview | Actif (forgot live 200) | « Mot de passe oublié » disponible sur Preview |
| Liens e-mail | Implicit (pas `pkce_`) après correctif mailer | Clic Gmail peut établir la session |
| Production SMTP / recovery | Hors scope — ne pas modifier | Prod inchangée |

## Comportements API Preview

- `POST /api/auth/register` → `confirmationRequired: true` si pas de session.
- `POST /api/auth/verification` → renvoi confirmation (anti-énumération si non connecté).
- `POST /api/auth/forgot` → 200 `via: supabase_auth_smtp_implicit` lorsque le flag recovery est actif.

## Tests exécutés (boîte interne)

1. Confirmation : e-mail reçu (modèle français Commercia AI), compte confirmé, redirection tableau de bord.
2. Recovery : e-mail reçu (modèle français Commercia AI), clic → `/reinitialiser`, mot de passe mis à jour, reconnexion 200.

Les modèles Auth Preview (confirmation, reset, changement de mot de passe, notifications de compte) ont été traduits et appliqués sur `livffvwtlwlyrfqetbwz` uniquement. Aucune campagne d’envoi n’a été déclenchée pour cette traduction.

## Message testeurs

> Créez un compte, confirmez l’e-mail reçu (vérifiez les indésirables). « Mot de passe oublié » est disponible sur cet environnement Preview.
