# Limites connues — bêta Preview testeurs

À communiquer **avant** les tests. Ces points ne sont **pas** des bugs à prioriser comme B1.

## Non opérationnel (ne jamais présenter comme livré)

| Fonction | Détail technique | Message côté produit |
| --- | --- | --- |
| **Shopify** | `TOOL_ACCESS.shopify.operational = false` ; Live write off | Connexion / publication non disponibles |
| **Vidéos IA** | `TOOL_ACCESS.videos.operational = false` ; `VIDEO_LIVE_ENABLED` non activé | Génération vidéo non disponible |

Les **idées TikTok** sont des textes d’idées Premium, pas une génération vidéo.

## Preview : simulations, pas d’IA réelle

Sur Preview :

- aucun appel IA facturable ;
- aucun crédit texte ou image débité ;
- aucun paiement demandé ;
- les résultats sont des exemples / simulations, clairement marqués.

Les quotas restent affichés pour que le testeur comprenne les formules.

## Quotas Free (nouveau compte)

| Type | Limite |
| --- | --- |
| Textes | 5 / mois |
| Images | 0 |
| Vidéos | 0 |

## Soft-launch / infra

- Accès Preview : Vercel Authentication reste active — invitation nominative requise.
- Les invitations Vercel Hobby sont limitées : l’équipe doit inviter chaque testeur avant le premier accès.
- Confirmation e-mail / reset Preview : délais ou spam possibles. Les modèles Auth Preview sont en français.
- Pages légales : brouillons — ne pas traiter comme validation juridique finale.
- Production (`commercia-ai-one.vercel.app`) : hors périmètre testeurs Preview.

## Comportements attendus (pas des régressions)

- Outil hors offre → message d’upgrade, pas de génération.
- Créations Preview enregistrées et marquées Démo.
- Compte non confirmé → connexion refusée. L’espace privé redirige aussi vers `/verifier-email` si la session n’a pas d’e-mail confirmé.
- Inscription : case 18 ans ou plus obligatoire. Les CGU restent un brouillon non opposable.

## Hors périmètre premiers testeurs

- Paiements, y compris Stripe TEST.
- Activation Live Stripe, DNS, migrations SQL Prod.
- Multi-établissements / équipe Business, sauf compte Business déjà préparé par l’équipe.
- Shopify Live write, vidéos IA live.
