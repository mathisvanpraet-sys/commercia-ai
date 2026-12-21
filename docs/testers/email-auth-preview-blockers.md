# E-mails Auth Preview — état observé

**Projet :** `livffvwtlwlyrfqetbwz` uniquement.  
**Interdit :** Production `syptbvgoahwbhxqotmdr`, e-mails commerçants, affichage de secrets.

## Observé le 2026-12-18 (Preview)

| Élément | État |
| --- | --- |
| Custom SMTP Preview | **ON** — host `smtp.resend.com`, port `465`, user `resend`, sender `Commercia AI <noreply@commercia-ai.com>` |
| Confirm email | ON (`mailer_autoconfirm: false`, `external_email: true`) |
| Confirmation inscription | E-mail reçu sur boîte interne ; lien **implicit** (`token` + `type=signup`), pas `pkce_` |
| Recovery | `POST /api/auth/forgot` → **200** `via: supabase_auth_smtp_implicit` |
| Recovery E2E | E-mail reçu ; clic Gmail → `/reinitialiser` ; mot de passe mis à jour ; `login-new` 200 |
| Modèles Auth | Français, identité Commercia AI, appliqués sur Preview uniquement (pas de campagne d’envoi) |

Les docs antérieures qui décrivaient SMTP OFF / recovery 503 sont **périmées** pour Preview.

## Correctifs code (working tree, Preview CLI)

- Inscription et renvoi de confirmation utilisent le mailer **implicit** (liens Gmail sans cookie PKCE).
- Callback `/auth/recuperation` lit `search.type ?? hash.type` pour renvoyer un signup vers `/connexion` plutôt que `/reinitialiser`.

Les correctifs mailer inscription et callback `type` sont inclus dans les déploiements Preview CLI suivants de `prep/finalization-launch-20261218`.

## Reste humain

- Ne pas activer SMTP Production sans GO.
- `commercia-ai.com` : le domaine d’envoi Resend est utilisé ; le site marketing custom n’est pas l’URL testeurs.
- Bounce historique Preview (15 déc.) : surveiller les prochains envois.

## Ne pas faire sans GO séparé

- SMTP Prod ON
- `AUTH_RECOVERY_SENDS_ENABLED` Prod
- DNS / domaine custom Auth
- Envoi vers des clients réels
