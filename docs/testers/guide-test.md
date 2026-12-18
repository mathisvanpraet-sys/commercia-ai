# Guide de test — premiers commerçants volontaires

Complément opérationnel du [parcours-testeurs.md](./parcours-testeurs.md).

## Fonctionnalités à essayer

| # | Zone | Actions |
| --- | --- | --- |
| A | Accueil / Tarifs | Lire offres, quotas, mentions indisponibles. Ne pas payer. |
| B | Inscription / Connexion | Créer un compte, confirmer l’e-mail, se reconnecter, mot de passe oublié |
| C | Dashboard | Quotas, tips Preview, liens vers outils |
| D | Outils Free | Instagram, Facebook, Publications, Descriptions |
| E | Simulations Preview | Générer, vérifier bandeau + non-débit |
| F | Créations | Liste, ouverture, libellé Démo |
| G | Outils Premium verrouillés | Visuels, PLV, Avis, Promotions — message + lien Tarifs |
| H | Mobile | Menu ☰, scroll, boutons, formulaires sur téléphone |
| I | Retours | Envoyer un message depuis `/retours` |

## Résultats attendus

- Inscription puis confirmation e-mail claire.
- Dashboard affiche l’offre et les quotas.
- Génération Preview : texte d’exemple / simulation, **0 crédit** consommé, **aucun** appel IA réel.
- Outil hors offre : message « Inclus à partir de… » + lien Tarifs, **aucun** débit.
- Vidéos / Shopify : indisponibles, **aucune** génération facturée.
- Créations : historique cohérent.
- Aucun paiement n’est demandé.

## Erreurs à signaler

Signalez surtout :

- Impossible de s’inscrire ou de se connecter.
- Page blanche, erreur 500, boucle de redirection.
- Quota qui baisse pendant une simulation Preview.
- Bouton qui ne réagit pas / lien cassé.
- Message d’erreur incompréhensible ou en anglais inattendu.
- Contenu généré absurde ou dangereux pour un commerce.
- Problème mobile (menu bloqué, clavier qui masque le bouton).
- Impression que Shopify ou la vidéo « marche » alors qu’ils ne doivent pas.

Pour chaque erreur : **page**, **appareil**, **étapes**, **attendu vs obtenu**, **capture** si possible.

## Limites connues (à ne pas traiter comme bugs)

Voir le détail dans [limites-connues.md](./limites-connues.md).

- Shopify : **non opérationnel**.
- Vidéos IA : **non opérationnelles**.
- Preview : simulations uniquement, pas d’IA réelle.
- Free : 5 textes / mois, pas d’images.
- E-mails Auth : confirmation / reset peuvent arriver en anglais, avec délai ou dans les indésirables.
- Accès Preview : invitation Vercel obligatoire.

## Fonctionnalités indisponibles

| Fonction | Statut | Message UX attendu |
| --- | --- | --- |
| Vidéos IA | Indisponible | Non ouvert — pas de facturation |
| Shopify | Indisponible | Connexion non ouverte |
| Images / PLV | Premium+ | Upgrade Tarifs |
| Avis / Promotions / TikTok | Premium+ | Upgrade Tarifs |
| Calendrier / Assistant | Pro+ | Upgrade Tarifs |
| Multi-établissements / équipe | Business | Hors Free |

## Consignes pour transmettre un retour

1. Utiliser le modèle dans [suivi-retours.md](./suivi-retours.md).
2. Une entrée = un sujet.
3. Classer : **Bug bloquant** · **Bug important** · **Amélioration UX** · **Nouvelle fonctionnalité** · **Suggestion commerciale**.
4. Indiquer que le test était sur la **bêta Preview** (simulations).
5. Ne pas envoyer de mots de passe ni de données clients réelles.
6. Canal principal : page **Vos retours** (`/retours`) une fois connecté.

## Checklist rapide avant envoi

- [ ] J’ai suivi au moins les étapes 1→7 du parcours
- [ ] J’ai noté l’offre affichée (Free / autre)
- [ ] J’ai précisé mobile ou desktop
- [ ] Je n’ai effectué aucun paiement
- [ ] Je n’ai pas signalé Shopify/vidéo « cassés » comme si c’était livré
