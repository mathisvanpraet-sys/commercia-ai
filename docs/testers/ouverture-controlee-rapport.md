# Ouverture contrôlée testeurs — rapport Preview

**Date :** 2026-12-18  
**Branche :** `prep/finalization-launch-20261218`  
**SHA git :** `27f1ead193daeb45180a3eeff17b14f3110f00e6`  
**PR #3 :** ouverte, non fusionnée  
**Preview testée :** `https://commercia-fma6zqjp7-mathisvanpraet-6611.vercel.app`  
**Supabase :** `livffvwtlwlyrfqetbwz` uniquement

Ce document ne contient aucun secret.

## Corrections réalisées

- Identification de la protection Preview : Vercel Authentication (`Require Log In`), visiteurs = membres d’équipe.
- Procédure d’invitation nominative sans désactiver la protection : `docs/testers/preview-access-invitation.md`.
- Mailer Auth implicit pour inscription / renvoi (liens Gmail sans PKCE).
- Callback `/auth/recuperation` : `search.type ?? hash.type`.
- SMTP Preview vérifié ON (Resend). Un premier cycle e-mail a été joué sur la Preview précédente ; le parcours complet doit être rejoué après le prochain déploiement du nouveau SHA.
- SQL `tester_feedback` relu, non destructif, **non appliqué**.
- Fixtures Free A/B isolées, confirmées, quota 0/5, aucune génération.
- Pages légales : liste des manques, aucune identité inventée.

## Accès Preview recommandé

Garder Vercel Authentication **ON**.  
Inviter chaque testeur via **Share → Invite users** sur le déploiement Preview.  
Ne pas envoyer l’URL Production `https://commercia-ai-one.vercel.app`.  
Ne pas transmettre le bypass automation.

## Blocages restants

- Testeurs externes bloqués tant que l’invitation Vercel n’est pas envoyée.
- Table `tester_feedback` absente (`PGRST205`) — fallback contact actif.
- Pages légales encore brouillons.
- Alias git Preview ne résout pas (Ignored Build Step = Don’t build anything).
- Parcours e-mail complet à rejouer après déploiement Preview du nouveau SHA.
- `.env.local` pointe encore vers l’hôte Production — ne pas l’utiliser pour des écritures.

## Autorisations humaines requises

1. Envoyer les invitations Vercel aux testeurs.
2. Appliquer `supabase/add-tester-feedback-v1.sql` sur Preview uniquement.
3. Vérifier le SHA poussé sur la PR #3.
4. Redeploy Preview CLI du nouveau SHA, puis rejouer inscription / confirmation / recovery.
5. Compléter et valider les pages légales.
6. Toute action Production, Stripe LIVE, merge PR #3, ou désactivation de protection.
