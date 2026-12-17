# E-mails Auth Preview — éléments manquants / portes humaines

**Projet :** `livffvwtlwlyrfqetbwz` uniquement.  
**Interdit :** Production `syptbvgoahwbhxqotmdr`, e-mails commerçants, affichage de secrets.

## Déjà prêt (non secret)

| Élément | État |
| --- | --- |
| Domaine Resend `commercia-ai.com` | Vérifié (docs ops) |
| Snippet SMTP Preview | `scripts/preview-supabase-resend-smtp.md.snippet.txt` (host/port/user/sender — **pas** le mot de passe) |
| Code forgot / recovery | Bloqué tant que `AUTH_RECOVERY_SENDS_ENABLED` unset |
| Confirm signup | Via mailer Supabase par défaut (SMTP custom OFF) |

## Manque pour un test d’envoi contrôlé sur Preview

1. **Activer Custom SMTP** dans Supabase Dashboard → Auth → SMTP (Preview only) avec le mot de passe = clé Resend `re_…` collée **uniquement** dans le Dashboard (jamais Git / chat).
2. **Boîte de test contrôlée** (jetable / inbox propriétaire) — aucune adresse commerçant.
3. Vérifier réception d’un e-mail de confirmation (inscription ou renvoi `/api/auth/verification`).
4. Seulement ensuite : `AUTH_RECOVERY_SENDS_ENABLED=1` sur **Preview** Vercel, puis tester forgot → reset.

## Ne pas faire sans GO séparé

- SMTP Prod ON  
- `AUTH_RECOVERY_SENDS_ENABLED` Prod  
- DNS / domaine custom Auth  
- Envoi vers des clients réels  

## Message testeurs (soft-launch)

Confirmation d’e-mail possible (délai / spam). « Mot de passe oublié » peut rester indisponible tant que SMTP + flag Preview ne sont pas validés.
