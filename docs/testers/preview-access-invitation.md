# Accès Preview — invitation contrôlée des testeurs

**Statut :** protection **toujours active**. Ne pas désactiver Vercel Authentication.  
**Preview uniquement.** Ne jamais envoyer les testeurs vers Production (`https://commercia-ai-one.vercel.app`).  
**Gel Production :** ne pas modifier Ignored Build Step / freeze.

## Protection identifiée (bloque les testeurs externes)

| Élément | Valeur observée |
| --- | --- |
| Protection projet | **Vercel Authentication** activée (`Require Log In` coché, mode **Standard Protection** ; API `ssoProtection.deploymentType = all_except_custom_domains`) |
| Accès exigé | Compte Vercel **membre de l’équipe** — un compte Vercel externe seul ne suffit pas |
| Mot de passe Vercel | Non configuré (`passwordProtection = null`) |
| Bypass automation | 1 secret `automation-bypass` présent — **réservé CI / agent**, jamais aux testeurs |
| Preuve publique | `GET` Preview sans session → **302** vers `https://vercel.com/sso-api?...` + corps `Protected by Vercel Authentication` |
| Alias git Preview | `commercia-ai-git-prep-finalization-launch-20261218-…vercel.app` **ne résout pas** (builds GitHub ignorés) |
| URL Production marketing | `https://commercia-ai-one.vercel.app` répond **200** publiquement — **hors périmètre testeurs Preview** |

Sans invitation, un testeur externe ne peut pas ouvrir l’URL Preview.

## Méthode recommandée (sans désactiver la protection)

**Invitation nominative Vercel (Share → Invite users)** — méthode officielle recommandée par Vercel :

1. Garder **Vercel Authentication** activée.
2. Ouvrir le déploiement Preview à tester (idéalement le dernier Ready de `prep/finalization-launch-20261218`).
3. **Share** → saisir l’e-mail du testeur → envoyer l’invitation.
4. Le testeur crée / se connecte à un compte Vercel, puis accède **uniquement** à ce déploiement.
5. Révoquer l’accès depuis le même dialogue Share à la fin du test.
6. Ensuite seulement : inscription Commercia (`/inscription`) avec confirmation e-mail.

Compte actuel : Password Protection = Pro uniquement (non actif). Shareable Links : **aucun lien actif**. Invitations nominatives restent la méthode recommandée ; sur offre Hobby le nombre de collaborateurs peut être limité à 1.

### Alternative (moins stricte)

**Shareable Link** (« Anyone with the link ») : lien avec jeton, protection toujours ON pour les autres visiteurs.  
Risque : le lien peut être transféré. À n’utiliser que si l’invitation nominative est impossible, avec révocation immédiate après les tests.

### Interdit

- Désactiver Vercel Authentication.
- Passer Deployment Protection à « Anyone ».
- Envoyer le secret `x-vercel-protection-bypass` / `VERCEL_AUTOMATION_BYPASS_SECRET`.
- Inviter via l’URL Production.
- Lever le gel Production pour « simplifier » l’accès.

## Procédure humaine (nécessite votre autorisation)

- [ ] Autoriser l’envoi des invitations Vercel aux e-mails testeurs
- [ ] Confirmer la liste des testeurs (petit groupe)
- [ ] Utiliser le dernier Preview Ready CLI de `prep/finalization-launch-20261218` (l’URL exacte est communiquée avec l’invitation ; ne pas réutiliser une ancienne URL de déploiement)
- [ ] Ne pas utiliser l’alias git `…-git-prep-finalization-launch-20261218-…` (ne résout pas tant que le gel ignore les builds)
- [ ] Révoquer les accès après la vague de tests

## Message d’invitation (brouillon)

> Vous êtes invité·e à tester Commercia AI sur un environnement **Preview** (pas la Production).  
> 1. Acceptez l’invitation Vercel (compte Vercel requis).  
> 2. Ouvrez le lien Preview fourni.  
> 3. Créez un compte Commercia et confirmez votre e-mail.  
> 4. Suivez `docs/testers/parcours-testeurs.md`.  
> Shopify, vidéos IA et paiements Live ne sont pas disponibles.  
> Les pages légales sont encore des brouillons.
