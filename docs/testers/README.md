# Programme premiers testeurs — Commercia AI

**Statut :** préparation Preview des premiers testeurs — **aucun commerçant n’a encore testé** dans ce cycle.  
**Environnement de test :** Preview Vercel (branche `prep/finalization-launch-20261218`) — pas la Production.  
**Paiements :** aucun paiement n’est demandé pendant cette bêta Preview.  
**IA :** aucun appel IA réel sur Preview. Les résultats sont des simulations.  
**Gel Vercel Production :** actif — aucun déploiement Production.

## Documents

| Document | Rôle |
| --- | --- |
| [guide-accueil.md](./guide-accueil.md) | Guide d’accueil commerçant (10 points) |
| [parcours-testeurs.md](./parcours-testeurs.md) | Parcours guidé commerçant |
| [fonctionnalites-disponibles.md](./fonctionnalites-disponibles.md) | Outils disponibles et indisponibles |
| [guide-test.md](./guide-test.md) | Guide de test : à essayer, attendu, erreurs, limites |
| [signaler-un-bug.md](./signaler-un-bug.md) | Procédure pour signaler un bug |
| [retour-experience.md](./retour-experience.md) | Procédure de retour d’expérience |
| [suivi-retours.md](./suivi-retours.md) | Classification des retours + modèle de résolution |
| [retours-log.md](./retours-log.md) | Journal des retours (à remplir au fil de l’eau) |
| [limites-connues.md](./limites-connues.md) | Fonctionnalités indisponibles / non opérationnelles |
| [preview-access-invitation.md](./preview-access-invitation.md) | Accès Preview sans désactiver la protection |
| [legal-missing-human-validation.md](./legal-missing-human-validation.md) | Infos légales manquantes — validation humaine |
| [email-resend-status.md](./email-resend-status.md) | État Resend / SMTP / recovery (sans secrets) |

## Règles absolues (équipe)

- Ne pas présenter **Shopify** ni les **vidéos IA** comme opérationnels.
- Aucun e-mail à un client réel hors comptes testeurs volontaires prévus.
- Ne pas déployer en Production, ne pas lever le gel Vercel, ne pas modifier Stripe / DNS / SQL Prod.
- Ne pas demander de paiement, même en mode test.
- Ne pas présenter les simulations Preview comme des textes rédigés par l’IA.

## Invitation type (interne)

> Bonjour, merci de tester Commercia AI.  
> Environnement **Preview** (pas la Production).  
> Accès : invitation Vercel (voir [preview-access-invitation.md](./preview-access-invitation.md)) — la protection Vercel Authentication reste active.  
> Suivez le parcours : `docs/testers/parcours-testeurs.md`.  
> Les résultats Preview sont des **simulations**, pas des générations IA réelles.  
> Aucun paiement n’est demandé.  
> Shopify et vidéos IA ne sont **pas** disponibles.  
> Envoyez vos retours via `/retours`.
