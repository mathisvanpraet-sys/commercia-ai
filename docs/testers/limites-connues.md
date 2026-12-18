# Limites connues — soft-launch testeurs

À communiquer **avant** les tests. Ces points ne sont **pas** des bugs à prioriser comme B1.

## Non opérationnel (ne jamais présenter comme livré)

| Fonction | Détail technique | Message côté produit |
| --- | --- | --- |
| **Shopify** | `TOOL_ACCESS.shopify.operational = false` ; Live write off | Connexion / publication non disponibles |
| **Vidéos IA** | `TOOL_ACCESS.videos.operational = false` ; `VIDEO_LIVE_ENABLED` non activé | Génération vidéo non disponible |

## Quotas Free (nouveau compte)

| Type | Limite |
| --- | --- |
| Textes | 5 / mois |
| Images | 0 |
| Vidéos | 0 |

Mode **démo** (Paramètres) : textes d’exemple, **sans** OpenAI, **sans** débit de crédits — recommandé pour découvrir l’UI.

**Important :** le mode démo s’applique aux **outils texte** (`/api/generate`). Les **visuels / PLV** (Premium) appellent toujours le fournisseur d’images et débitent un crédit image en cas de succès — ne pas les présenter comme « gratuits en démo ».

## Soft-launch / infra

- URL publique Vercel (domaine custom hors scope sans GO).
- Stripe **TEST** côté équipe ; **pas** de paiement Live.
- Gel Vercel Prod : builds ignorés tant que gel actif.
- Confirmation e-mail / reset Preview : SMTP custom actif ; délais ou spam possibles. Toujours ouvrir le lien depuis la boîte du testeur.
- Accès Preview : Vercel Authentication reste active — invitation nominative requise.
- Pages légales : brouillons / soft-launch — ne pas traiter comme validation juridique finale.

## Comportements attendus (pas des régressions)

- Outil hors offre → message d’upgrade, pas de génération.
- Échec fournisseur OpenAI → **pas** de débit crédit.
- Titres SEO pages publiques : une seule occurrence de « Commercia AI » (correctif `32fb4e5`).

## Hors périmètre premiers testeurs

- Multi-établissements / équipe Business.
- Campagnes marketing avancées.
- Activation Live Stripe, DNS, migrations SQL Prod, e-mails clients hors volontaires.
