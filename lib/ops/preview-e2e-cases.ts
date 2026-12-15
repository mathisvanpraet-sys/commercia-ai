/**
 * Structured E2E cases for Preview (stripe-test).
 * Automated smoke covers unauthenticated probes only unless a bypass secret
 * is injected via process env (never committed).
 */

export type E2ECaseId =
  | "env_preview_hosts"
  | "sso_or_bypass"
  | "register_login"
  | "image_generate"
  | "creation_history"
  | "quota_debit"
  | "storage_private"
  | "stripe_checkout"
  | "stripe_portal"
  | "stripe_cancel"
  | "stripe_webhook_grace"
  | "account_delete"
  | "org_roles_invites"
  | "org_isolation"
  | "org_establishments_campaigns";

export type E2ECase = {
  id: E2ECaseId;
  title: string;
  automation: "smoke" | "manual" | "hybrid";
  procedure: string[];
  expected: string[];
};

export const PREVIEW_E2E_CASES: E2ECase[] = [
  {
    id: "env_preview_hosts",
    title: "Environnement Preview (Supabase + Stripe TEST)",
    automation: "manual",
    procedure: [
      "Vercel → Project → Settings → Environment Variables → filtre Preview.",
      "Vérifier NEXT_PUBLIC_SUPABASE_URL = projet livffvwtlwlyrfqetbwz (Preview).",
      "Vérifier SUPABASE_URL identique + SERVICE_ROLE Preview (jamais Prod).",
      "Vérifier STRIPE_MODE=test et clés sk_test_ / whsec_ de test.",
      "Ne pas utiliser .env.local local s'il pointe encore vers Production.",
    ],
    expected: [
      "Aucun hôte Prod dans les variables Preview.",
      "Stripe Dashboard en mode Test pour les événements reçus.",
    ],
  },
  {
    id: "sso_or_bypass",
    title: "Accès Preview avec Deployment Protection (SSO)",
    automation: "hybrid",
    procedure: [
      "Garder Vercel Authentication activée.",
      "Pour automation : Project → Deployment Protection → Protection Bypass for Automation → Create.",
      "Stocker le secret uniquement dans un secret manager / variable shell locale non versionnée (VERCEL_AUTOMATION_BYPASS_SECRET).",
      "Ne jamais coller le secret dans le chat, Git, .env.example valorisé, ou logs.",
      "Alternative : navigateur déjà authentifié Vercel (session propriétaire).",
    ],
    expected: [
      "GET Preview renvoie 200 HTML app (pas la page login Vercel) avec bypass ou session.",
      "Sans bypass ni session : redirection login Vercel (attendu).",
    ],
  },
  {
    id: "register_login",
    title: "Inscription et connexion",
    automation: "manual",
    procedure: [
      "Ouvrir /inscription sur Preview (session Vercel OK).",
      "Créer un compte jetable (e-mail + mot de passe ≥ 8).",
      "Confirmer l'e-mail si confirmationRequired.",
      "Se connecter via /connexion.",
      "Ouvrir /dashboard et /api/account.",
    ],
    expected: [
      "Utilisateur visible dans Supabase Preview → Authentication → Users.",
      "GET /api/account → 200 avec plan free (ou admin si allowlist).",
      "Aucun utilisateur créé dans le projet Production.",
    ],
  },
  {
    id: "image_generate",
    title: "Génération image /api/media/image",
    automation: "manual",
    procedure: [
      "Compte Premium TEST (Checkout test) ou admin Preview avec quota image.",
      "POST /api/media/image avec tool=visuels et fields (produit, format, style) du brief Boulangerie.",
      "Noter used/limit/remaining et imageUrl signée.",
    ],
    expected: [
      "200 + imageUrl https signée (pas d'URL publique permanente).",
      "Création listée ensuite dans /creations.",
      "Échec OpenAI → message d'erreur et pas de débit (retester volontairement avec brief invalide uniquement si besoin).",
    ],
  },
  {
    id: "creation_history",
    title: "Enregistrement et historique",
    automation: "manual",
    procedure: [
      "Après génération réussie, ouvrir /creations.",
      "Rafraîchir la page.",
      "GET /api/creations.",
    ],
    expected: [
      "La création image apparaît avec titre produit.",
      "Persistance après refresh.",
    ],
  },
  {
    id: "quota_debit",
    title: "Débit exact du quota image",
    automation: "manual",
    procedure: [
      "Noter quotas.images.used avant génération.",
      "Générer 1 image OK.",
      "Relire /api/account.",
      "Comparer used = avant + 1.",
    ],
    expected: [
      "used augmente de 1 uniquement après succès.",
      "Free sans images → 403 sans appel OpenAI facturé côté app (gate).",
    ],
  },
  {
    id: "storage_private",
    title: "Storage privé",
    automation: "manual",
    procedure: [
      "Depuis la réponse image, copier le path Storage (userId/…).",
      "Tenter l'URL publique brute du bucket (sans signature) dans un onglet privé.",
      "Ouvrir l'imageUrl signée renvoyée par l'API.",
    ],
    expected: [
      "URL publique non signée → 400/403/404.",
      "URL signée → 200 image pendant la TTL.",
      "Bucket creation-images public=false.",
    ],
  },
  {
    id: "stripe_checkout",
    title: "Stripe Checkout TEST",
    automation: "manual",
    procedure: [
      "Compte client non-admin sur Preview.",
      "POST /api/billing/checkout { plan: \"premium\" } ou bouton Tarifs.",
      "Carte test 4242 4242 4242 4242, date future, CVC quelconque.",
      "Revenir sur /parametres?paiement=ok.",
    ],
    expected: [
      "Session Checkout en mode test (pas de vrai débit).",
      "Après webhook : plan premium dans subscriptions Preview.",
      "Aucun événement Live Stripe.",
    ],
  },
  {
    id: "stripe_portal",
    title: "Portail client Stripe TEST",
    automation: "manual",
    procedure: [
      "Compte avec stripe_customer_id après Checkout.",
      "POST /api/billing/portal depuis Paramètres.",
      "Mettre à jour un moyen de paiement test ou consulter factures.",
    ],
    expected: [
      "URL billing.stripe.com (test).",
      "Retour possible vers l'app Preview.",
    ],
  },
  {
    id: "stripe_cancel",
    title: "Annulation d'abonnement",
    automation: "manual",
    procedure: [
      "Via portail : annuler à la fin de période ou immédiatement selon options portal.",
      "Observer customer.subscription.updated/deleted dans Stripe TEST + table subscriptions.",
    ],
    expected: [
      "Annulation volontaire → plan free (ou fin de période puis free selon config portal).",
      "Pas de past_due si cancel volontaire (sauf reason payment_failed).",
    ],
  },
  {
    id: "stripe_webhook_grace",
    title: "Webhooks et grâce 7 jours",
    automation: "hybrid",
    procedure: [
      "Smoke : POST /api/billing/webhook sans signature → refus.",
      "Manuel : dans Stripe TEST, simuler invoice.payment_failed sur un abo actif.",
      "Vérifier stripe_status=past_due et stripe_grace_expires_at ≈ now+7j.",
      "Pendant la grâce : outils Premium encore accessibles.",
      "Après expiration (ou GET /api/billing/expire-graces avec CRON_SECRET Preview) : effective free.",
    ],
    expected: [
      "Signature invalide → 4xx, aucun claim.",
      "Doublon event id → traité une seule fois.",
      "Grâce 7 jours respectée.",
    ],
  },
  {
    id: "account_delete",
    title: "Suppression compte jetable",
    automation: "manual",
    procedure: [
      "Créer un compte jetable Preview (jamais un vrai client).",
      "Générer au moins une création si possible.",
      "Paramètres → saisir exactement SUPPRIMER MON COMPTE.",
      "POST /api/account/delete.",
      "Vérifier Auth user absent, creations absentes, storage userId/ vidé.",
      "Tenter reconnexion.",
    ],
    expected: [
      "ok:true, session terminée.",
      "stripe_events conservés si existants.",
      "Compte admin → 403.",
      "Impossible de se reconnecter avec le même user Auth.",
    ],
  },
  {
    id: "org_roles_invites",
    title: "Wave 8 — rôles & invitations (comptes jetables)",
    automation: "manual",
    procedure: [
      "Sur Preview SSO : créer Owner Business jetable (email +preview-w8-owner).",
      "Inviter Admin, Editor, Viewer (e-mails jetables distincts).",
      "Sur chaque compte invité : ouvrir le lien → Accepter ou Refuser (plus d'auto-accept).",
      "Tester révocation d'une invitation pending depuis Owner.",
      "Viewer : POST /api/generate → 403. Editor : UI outils accessible (sans OpenAI si non autorisé).",
      "Editor : tenter PATCH /api/org/members → 403. Admin : ne peut pas nommer un autre admin.",
    ],
    expected: [
      "Accept/refus explicites.",
      "Viewer bloqué génération.",
      "Transfert owner impossible (400).",
      "Aucun compte réel utilisé.",
    ],
  },
  {
    id: "org_isolation",
    title: "Wave 8 — isolation deux organisations",
    automation: "manual",
    procedure: [
      "Créer Org A (owner A) et Org B (owner B), comptes jetables Preview.",
      "Créer un établissement + campagne dans chaque org.",
      "Avec session A : GET /api/establishments, /api/marketing/campaigns — ne doit voir que A.",
      "Tenter PATCH établissement de B avec id copié → 403/404.",
      "Vérifier quotas A et B indépendants via /api/account.",
    ],
    expected: [
      "Aucune fuite cross-org (établissements, campagnes, membres).",
      "Writes service-role uniquement via API Next (RLS SELECT-only).",
    ],
  },
  {
    id: "org_establishments_campaigns",
    title: "Wave 8 — établissements & campagnes limites",
    automation: "manual",
    procedure: [
      "Owner Business jetable : créer jusqu'à 5 établissements actifs.",
      "6e création → erreur limite.",
      "Définir un non-principal comme principal, archiver l'ancien.",
      "Créer campagnes actives jusqu'à 50 (ou stopper avant si trop long : tester au moins 2 + message limite en sim).",
      "Associer campagne à un établissement de la même org uniquement.",
    ],
    expected: [
      "Limites 5 / 10 / 50 respectées.",
      "Principal unique côté app (index SQL optionnel non appliqué tant que non confirmé).",
    ],
  },
];

export function listE2ECaseIds() {
  return PREVIEW_E2E_CASES.map((item) => item.id);
}
