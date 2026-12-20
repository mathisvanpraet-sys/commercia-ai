# Durcissement code Preview — 20 décembre 2026

Branche : `prep/finalization-launch-20261218`  
Production : gelée. Aucun merge, deploy, SQL Production, Stripe LIVE, DNS.

## Correctifs code (sans accès Production)

- Quota avis / calendrier : le client ne peut plus forcer `demo: true`.
- Assist avis / calendrier / PLV : gate org (viewer bloqué) + admin client requis.
- Overlay org : client administratif manquant → compte illisible, plus de fallback solo.
- Quota média : `42P01` / `PGRST205` uniquement si `usage_media_months` est nommé.
- Caps org (membres, établissements, campagnes) : erreur de count → 503.
- Duplication de campagne : même plafond d’actives.
- Shopify uninstall : 503 si la révocation échoue.
- Inscription : 18+ côté UI et API.
- Pages privées : e-mail non confirmé → `/verifier-email`.
- Déconnexion header marketing : `/api/auth/logout`.
- Webhook Checkout : UUID + concordance `client_reference_id` / `metadata.user_id`.
- Statut Stripe `incomplete` → offre Free.
- Génération : JSON invalide → 400.
- Checkout / portail / reset / suppression : limite IP.
- Sitemap : brouillons légaux `noindex` exclus tant qu’ils ne sont pas validés.

## SQL Preview non appliqué ici

À appliquer seulement sur Preview, avec confirmation humaine, jamais sur Production :

- `supabase/harden-creations-select-owner-v1.sql`
- `supabase/harden-org-invitations-select-v1.sql`

Tant que ces scripts ne sont pas appliqués, un client PostgREST authentifié peut encore lire les créations d’un collègue (policy Wave C) et les `token_hash` d’invitation.

## Hors de cette passe

Confirm email / SMTP Production, pages légales, DNS, Wave B/C Production, Stripe LIVE, revue humaine de la PR #3, deploy Production.
