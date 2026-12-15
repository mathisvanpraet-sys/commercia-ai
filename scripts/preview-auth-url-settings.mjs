/**
 * Exact Supabase Preview Auth → URL Configuration settings (stripe-test).
 * Read-only printer — does not call Supabase Management API.
 *
 *   node scripts/preview-auth-url-settings.mjs
 */
const PREVIEW_REF = "livffvwtlwlyrfqetbwz";
const PREVIEW_HOST = `${PREVIEW_REF}.supabase.co`;
const PROD_HOST = "syptbvgoahwbhxqotmdr.supabase.co";
const SITE_URL =
  "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";

const REDIRECT_URLS = [
  // Stable Preview alias (preferred Site URL host)
  `${SITE_URL}/auth/recuperation`,
  `${SITE_URL}/auth/recuperation?**`,
  `${SITE_URL}/**`,
  // Ephemeral Vercel Preview deployment URLs (same team)
  "https://commercia-*-mathisvanpraet-6611.vercel.app/**",
  // Local next dev (optional; remove if unused)
  "http://localhost:3000/auth/recuperation",
  "http://localhost:3000/auth/recuperation?**",
];

const FORBIDDEN_IN_PREVIEW = [
  "https://commercia-ai.com",
  "https://www.commercia-ai.com",
  "https://commercia-ai.com/**",
  "https://www.commercia-ai.com/**",
  PROD_HOST,
];

const settings = {
  project: {
    nameHint: "commercia-ai-preview",
    ref: PREVIEW_REF,
    host: PREVIEW_HOST,
    dashboardAuthUrls: `https://supabase.com/dashboard/project/${PREVIEW_REF}/auth/url-configuration`,
    dashboardEmailTemplates: `https://supabase.com/dashboard/project/${PREVIEW_REF}/auth/templates`,
    dashboardProviders: `https://supabase.com/dashboard/project/${PREVIEW_REF}/auth/providers`,
  },
  urlConfiguration: {
    siteUrl: SITE_URL,
    redirectUrls: REDIRECT_URLS,
    neverAddOnPreview: FORBIDDEN_IN_PREVIEW,
  },
  providers: {
    email: {
      confirmEmail: true,
      doNotDisable: true,
    },
  },
  templates: {
    confirmSignup: {
      mustContain: ["{{ .ConfirmationURL }}"],
      subjectHint: "Confirmez votre e-mail — Commercia AI",
    },
    resetPassword: {
      mustContain: ["{{ .ConfirmationURL }}"],
      subjectHint: "Réinitialisez votre mot de passe — Commercia AI",
    },
  },
  appCallbacks: {
    signupEmailRedirectTo: `${SITE_URL}/auth/recuperation?type=signup`,
    recoveryRedirectTo: `${SITE_URL}/auth/recuperation`,
  },
  humanSteps: [
    "Ouvrir le projet Preview uniquement (ref livffvwtlwlyrfqetbwz). Ne pas ouvrir Production.",
    "Authentication → URL Configuration.",
    `Site URL = ${SITE_URL}`,
    "Redirect URLs = coller la liste redirectUrls ci-dessous (une URL par ligne).",
    "Retirer toute URL commercia-ai.com / www.commercia-ai.com de ce projet Preview.",
    "Save changes.",
    "Authentication → Providers → Email : Confirm email = ON (ne pas désactiver).",
    "Authentication → Email Templates : Confirm signup + Reset password contiennent {{ .ConfirmationURL }}.",
    "Lancer le test réel: node scripts/preview-auth-email-real-test.mjs print",
  ],
};

console.log(JSON.stringify(settings, null, 2));
console.log("\n--- Redirect URLs (copy/paste) ---\n");
console.log(REDIRECT_URLS.join("\n"));
