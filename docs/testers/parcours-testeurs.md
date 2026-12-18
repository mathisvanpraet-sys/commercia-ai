# Parcours testeur — Commercia AI

Parcours simple pour un commerçant qui découvre le SaaS. Durée indicative : **20–40 minutes**.

**URL :** Preview Vercel communiquée à l’invitation. Pas la Production.  
**Accès :** invitation Vercel obligatoire. La protection n’est pas désactivée.

---

## 1. Découverte

1. Ouvrir la page d’accueil.
2. Lire en quoi consiste Commercia AI (contenu marketing pour commerces).
3. Parcourir **Tarifs** (`/tarifs`) sans payer.

**Attendu :** offres Free / Premium / Pro / Business lisibles ; vidéos et Shopify marqués indisponibles ; aucun paiement demandé.

---

## 2. Inscription

1. Cliquer **S’inscrire** (`/inscription`).
2. Renseigner nom, e-mail de test, mot de passe (≥ 8 caractères).
3. Valider **Créer mon compte**.
4. Ouvrir l’e-mail de confirmation (vérifier les indésirables). Le message peut encore être en anglais.

**Attendu :** confirmation e-mail obligatoire avant la première connexion.

---

## 3. Connexion

1. Aller sur `/connexion`.
2. Se connecter avec le même e-mail / mot de passe.
3. Vérifier l’arrivée sur le **tableau de bord**.
4. Tester **Mot de passe oublié** seulement si vous voulez vérifier le reset.

**Attendu :** redirection vers `/dashboard` (ou la page demandée via `?next=`). Un compte non confirmé ne peut pas se connecter.

---

## 4. Tableau de bord

1. Lire le message de bienvenue et l’offre affichée (**Free** pour un nouveau compte).
2. Repérer les **quotas** (texte / images / vidéos).
3. Noter le bandeau **Preview · simulations**.

**Attendu :** Free ≈ **5 textes**, **0 image**, vidéos indisponibles. Les simulations Preview ne débitent pas les quotas.

---

## 5. Outils IA

1. Ouvrir le menu (☰ sur mobile).
2. Essayer un outil Free : **Instagram**, **Facebook**, **Publications** ou **Descriptions**.
3. Observer les outils verrouillés (Premium / Pro / Business).

**Attendu :** outils Free utilisables ; Premium/Pro accessibles en lecture avec message d’upgrade ; **Vidéos** et **Shopify** = indisponibles.

---

## 6. Première génération

1. Ouvrir Instagram.
2. Remplir les champs (commerce, sujet, ton) → générer.
3. Copier le résultat si utile.

**Attendu :** bandeau « Démonstration » / simulation Preview, texte d’exemple, **aucun** crédit débité, **aucun** appel IA réel.

---

## 7. Créations

1. Aller dans **Créations**.
2. Retrouver la génération précédente.
3. Vérifier le libellé **Démo**.

**Attendu :** historique visible, contenu cohérent avec l’outil utilisé.

---

## 8. Formules

1. Retourner sur `/tarifs`.
2. Lire le comparatif des quatre formules.
3. **Ne pas payer.** Cette bêta Preview ne demande aucun paiement.

**Attendu :** comprendre Free vs Premium vs Pro vs Business.  
**Ne pas** promettre Shopify ni vidéos opérationnels.

| Formule | Textes / mois | Images / mois | Inclus (opérationnel) | Indisponible |
| --- | --- | --- | --- | --- |
| Free | 5 | 0 | Instagram, Facebook, Publications, Descriptions | Premium+ |
| Premium | 80 | 20 | + Promotions, idées TikTok, visuels, PLV, avis | Calendrier / Assistant |
| Pro | 300 | 50 | + Calendrier, Assistant | Vidéos IA |
| Business | 1000 | 150 | + multi-établissements / équipe | Shopify, vidéos IA |

Les idées TikTok sont des **textes d’idées**, pas une génération vidéo.

---

## 9. Retour d’expérience

1. Une fois connecté, ouvrir **Vos retours** (`/retours`).
2. Choisir : problème, point apprécié, ou amélioration.
3. Envoyer un message court (sans mot de passe ni données clients).
4. Le retour est enregistré et lié au compte.
5. Pour un bug, suivez [signaler-un-bug.md](./signaler-un-bug.md).
6. Pour le ressenti global, suivez [retour-experience.md](./retour-experience.md).

**Merci** — votre retour priorise les corrections avant l’ouverture plus large.
