# Ouverture contrôlée testeurs — rapport Preview

**Date :** 2026-12-18  
**Branche :** `prep/finalization-launch-20261218`  
**SHA fonctionnel déployé :** `59888d12a31062990fc0ee226f1c2f659158775e`  
**PR #3 :** ouverte, non fusionnée — https://github.com/mathisvanpraet-sys/commercia-ai/pull/3  
**Preview :** `https://commercia-fxuagj7z4-mathisvanpraet-6611.vercel.app`  
**Supabase :** `livffvwtlwlyrfqetbwz` uniquement

Ce document ne contient aucun secret.

## Corrections réalisées

- Mailer Auth implicit pour inscription / renvoi (liens Gmail sans PKCE).
- Callback `/auth/recuperation` : `search.type ?? hash.type` (live sur la Preview ci-dessus).
- SMTP Preview vérifié ON (Resend).
- SQL `tester_feedback` relu, non destructif, **non appliqué**.
- Fixtures Free A/B isolées préparées précédemment ; le rejeu e-mail post-déploiement a utilisé un compte neuf.
- Pages légales : liste des manques, aucune identité inventée.

## Tests locaux

- Unitaires : 370/370
- Tests Auth : 29/29
- TypeScript : OK
- Build Next.js : OK

## Parcours e-mail rejoué après déploiement

Compte interne `mathisvanpraet+commercia.final.1797611850768@gmail.com` sur la Preview `fxuagj7z4` :

1. Inscription → `confirmationRequired: true`
2. E-mail Gmail reçu, lien implicit `type=signup`, redirect Preview
3. Confirmation → `/connexion?confirme=1` puis `/dashboard`
4. Connexion → 200, `emailVerified: true`
5. Mot de passe oublié → 200 `via: supabase_auth_smtp_implicit`, e-mail reçu
6. Clic Gmail → `/reinitialiser`, mot de passe mis à jour
7. Nouvelle connexion → 200

## Accès Preview recommandé

Garder Vercel Authentication **ON**.  
Inviter chaque testeur via **Share → Invite users**.  
Ne pas envoyer l’URL Production.  
Ne pas transmettre le bypass automation.

## Blocages restants

- Testeurs externes bloqués tant que l’invitation Vercel n’est pas envoyée.
- Table `tester_feedback` absente (`PGRST205`) — fallback contact actif.
- Pages légales encore brouillons.
- Alias git Preview ne résout pas (Ignored Build Step = Don’t build anything).
- `.env.local` pointe encore vers l’hôte Production — ne pas l’utiliser pour des écritures.

## Autorisations humaines requises

1. Envoyer les invitations Vercel aux testeurs.
2. Appliquer `supabase/add-tester-feedback-v1.sql` sur Preview uniquement.
3. Compléter et valider les pages légales.
4. Toute action Production, Stripe LIVE, merge PR #3, ou désactivation de protection.
