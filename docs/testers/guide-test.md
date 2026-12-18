# Guide de test — premiers commerçants volontaires

Complément opérationnel du [parcours-testeurs.md](./parcours-testeurs.md).

## Fonctionnalités à essayer

| # | Zone | Actions |
| --- | --- | --- |
| A | Accueil / Tarifs | Lire offres, FAQ quotas, mentions « Prévu » |
| B | Inscription / Connexion | Créer un compte, confirmer l’e-mail, se reconnecter, mot de passe oublié |
| C | Dashboard | Quotas, tips, liens vers outils |
| D | Outils Free | Instagram, Facebook, Publications, Descriptions |
| E | Mode démo | Activer dans Paramètres, générer, vérifier bandeau + non-débit |
| F | Mode réel *(1–2 essais max sur Free)* | Générer, vérifier débit 1 crédit |
| G | Créations | Liste, ouverture, libellé Démo |
| H | Outils Premium verrouillés | Visuels, PLV, Avis, Promotions — message + lien Tarifs |
| I | Mobile | Menu ☰, scroll, boutons, formulaires sur téléphone |
| J | Abonnements | Comprendre Free vs Premium **sans** payer Live |

## Résultats attendus

- Inscription ou confirmation e-mail claire.
- Dashboard affiche l’offre et les quotas.
- Génération démo : texte exemple, **0 crédit** consommé.
- Génération réelle réussie : **1 crédit** du bon type.
- Outil hors offre : message « Inclus à partir de… » + lien Tarifs, **aucun** débit.
- Vidéos / Shopify : indisponibles / « Bientôt », **aucune** génération facturée.
- Créations : historique cohérent.

## Erreurs à signaler

Signalez surtout :

- Impossible de s’inscrire ou de se connecter.
- Page blanche, erreur 500, boucle de redirection.
- Quota qui baisse en mode démo.
- Bouton qui ne réagit pas / lien cassé.
- Message d’erreur incompréhensible ou en anglais inattendu.
- Contenu généré absurde ou dangereux pour un commerce.
- Problème mobile (menu bloqué, clavier qui masque le bouton).
- Impression que Shopify ou la vidéo « marche » alors qu’ils ne doivent pas.

Pour chaque erreur : **page**, **appareil**, **étapes**, **attendu vs obtenu**, **capture** si possible.

## Limites connues (à ne pas traiter comme bugs)

Voir le détail dans [limites-connues.md](./limites-connues.md).

- Shopify : **non opérationnel**.
- Vidéos IA : **non opérationnelles** (`VIDEO_LIVE` off).
- Free : 5 textes / mois, pas d’images.
- Soft-launch : domaine Vercel, Stripe TEST côté équipe, gel des builds Prod.
- E-mails Auth : confirmation / reset peuvent dépendre de la config SMTP (délais ou spam).

## Fonctionnalités indisponibles

| Fonction | Statut | Message UX attendu |
| --- | --- | --- |
| Vidéos IA | Indisponible | Bientôt / non prêt — pas de facturation |
| Shopify | Indisponible | Bientôt / non prêt — pas de publication live |
| Images / PLV | Premium+ | Upgrade Tarifs |
| Avis / Promotions / TikTok | Premium+ | Upgrade Tarifs |
| Calendrier / Assistant | Pro+ | Upgrade Tarifs |
| Multi-établissements / équipe | Business | Hors Free |

## Consignes pour transmettre un retour

1. Utiliser le modèle dans [suivi-retours.md](./suivi-retours.md).
2. Une entrée = un sujet (ne pas mélanger 5 bugs dans un seul paragraphe).
3. Classer : **Bug bloquant** · **Bug important** · **Amélioration UX** · **Nouvelle fonctionnalité** · **Suggestion commerciale**.
4. Indiquer si le test était en **mode démo** ou **réel**.
5. Ne pas envoyer de mots de passe ni de données clients réelles dans les retours.
6. Canal principal : page **Vos retours** (`/retours`) une fois connecté. N’envoyez pas de données clients.

## Checklist rapide avant envoi

- [ ] J’ai suivi au moins les étapes 1→7 du parcours  
- [ ] J’ai noté l’offre affichée (Free / autre)  
- [ ] J’ai précisé mobile ou desktop  
- [ ] Je n’ai pas demandé de paiement Live  
- [ ] Je n’ai pas signalé Shopify/vidéo « cassés » comme si c’était livré  
