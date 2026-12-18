# Programme premiers testeurs — Commercia AI

**Statut :** préparation Preview des premiers testeurs — **aucun commerçant n’a encore testé** dans ce cycle.  
**Environnement de test :** Preview Vercel (branche `prep/finalization-launch-20261218`) — pas la Production.  
**Paiements :** Stripe **TEST** uniquement — aucune carte réelle / Live.  
**Gel Vercel Production :** actif — aucun déploiement Production.

## Documents

| Document | Rôle |
| --- | --- |
| [parcours-testeurs.md](./parcours-testeurs.md) | Parcours guidé commerçant (9 étapes) |
| [guide-test.md](./guide-test.md) | Guide de test : à essayer, attendu, erreurs, limites |
| [suivi-retours.md](./suivi-retours.md) | Classification des retours + modèle de résolution |
| [retours-log.md](./retours-log.md) | Journal des retours (à remplir au fil de l’eau) |
| [limites-connues.md](./limites-connues.md) | Fonctionnalités indisponibles / non opérationnelles |
| [recuperation-wip-seo.md](./recuperation-wip-seo.md) | Récupération WIP + SEO `32fb4e5` (17/12/2026) |
| [email-resend-status.md](./email-resend-status.md) | État Resend / SMTP / recovery (sans secrets) |
| [preview-access-invitation.md](./preview-access-invitation.md) | Accès Preview sans désactiver la protection |
| [feedback-sql-preview-apply.md](./feedback-sql-preview-apply.md) | SQL `tester_feedback` préparé, non appliqué |
| [legal-missing-human-validation.md](./legal-missing-human-validation.md) | Infos légales manquantes — validation humaine |
| [free-quota-fixtures.md](./free-quota-fixtures.md) | Fixtures Free isolées pour tests quotas |
| [ouverture-controlee-rapport.md](./ouverture-controlee-rapport.md) | Rapport d’ouverture contrôlée Preview |
| [images-premium-status.md](./images-premium-status.md) | Images Premium (sans dépense OpenAI) |

## Règles absolues (équipe)

- Ne pas présenter **Shopify** ni les **vidéos IA** comme opérationnels.
- Aucun e-mail à un client réel hors comptes testeurs volontaires prévus.
- Ne pas déployer en Production, ne pas lever le gel Vercel, ne pas modifier Stripe / DNS / SQL Prod.
- Quotas Free : **5 textes / mois** — privilégier le **mode démo** pour économiser crédits et coûts OpenAI.

## Invitation type (interne)

> Bonjour, merci de tester Commercia AI.  
> Environnement **Preview** (pas la Production `commercia-ai-one.vercel.app`).  
> Accès : invitation Vercel (voir [preview-access-invitation.md](./preview-access-invitation.md)) — la protection Vercel Authentication reste active.  
> Suivez le parcours : `docs/testers/parcours-testeurs.md` (ou le résumé envoyé par e-mail).  
> Shopify et vidéos IA ne sont **pas** disponibles pour le moment.  
> Envoyez vos retours via `/retours` ou la grille « Bug bloquant / important / UX / idée / commercial ».
