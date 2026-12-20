# Durcissement code Preview — 21 décembre 2026

Branche : `prep/finalization-launch-20261218`  
Production : gelée. Aucun merge, deploy, SQL distant, Stripe LIVE, DNS.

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
- Checkout / portail / reset / suppression : limite IP persistante (Wave B).
- Sitemap : brouillons légaux `noindex` exclus tant qu’ils ne sont pas validés.
- Feedback : `PGRST205` / fonction absente uniquement si `tester_feedback` ou le RPC est nommé.
- `record_generation` / image / vidéo : retry 6→5 arguments si l’overload est absent ou ambigu. Les erreurs d’organisation (`organization selection required`) ne sont jamais rejouées en 5-arg `LIMIT 1`.
- Wave B : rate-limit authentifié et IP persistants. Plus de fallback mémoire en chemin live. Magasin absent → 503.

## SQL Preview non appliqué ici

À appliquer seulement sur Preview, avec confirmation humaine, jamais sur Production :

1. `supabase/add-api-request-guards.sql` (Wave B authentifié, déjà préparé)
2. `supabase/add-ip-rate-windows-v1.sql` (Wave B IP)
3. `supabase/harden-creations-select-owner-v1.sql`
4. `supabase/harden-org-invitations-select-v1.sql`

Vérifications lecture seule (après GO humain) :

- `supabase/verify-harden-creations-invitations-readonly.sql`
- `supabase/verify-ip-rate-windows-readonly.sql`

Tant que ces scripts ne sont pas appliqués :

- un client PostgREST authentifié peut encore lire les créations d’un collègue (policy Wave C) et les `token_hash` d’invitation ;
- les routes live Wave B répondent 503 au lieu d’utiliser un compteur mémoire.

## Hors de cette passe

Confirm email / SMTP Production, pages légales, DNS, Wave B/C Production, Stripe LIVE, revue humaine de la PR #3, deploy Production.
