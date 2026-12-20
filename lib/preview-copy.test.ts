import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import type { Account } from "./account.ts";
import {
  PREVIEW_SIMULATION_NOTICE,
  imageCreditConsumedNotice,
  textCreditConsumedNotice,
  toolQuotaStatusLine,
} from "./preview-copy.ts";

const previewAccount: Account = {
  name: "Test",
  email: "tester@example.com",
  shopName: "",
  plan: "free",
  mode: "demo",
  used: 0,
  limit: 5,
  remaining: 5,
  emailVerified: true,
  isAdmin: false,
  previewSimulation: true,
  quotas: {
    text: { used: 0, limit: 5, remaining: 5 },
    images: { used: 0, limit: 0, remaining: 0 },
    videos: { used: 0, limit: 0, remaining: 0 },
  },
};

test("Preview quota copy never tells testers to switch to live debiting", () => {
  const line = toolQuotaStatusLine(previewAccount, "Free");
  assert.match(line, /simulations uniquement/);
  assert.doesNotMatch(line, /images hors démo/);
  assert.doesNotMatch(line, /1 crédit si succès/);
  assert.equal(PREVIEW_SIMULATION_NOTICE.includes("aucun paiement"), true);
});

test("Preview success notices do not claim a credit was consumed", () => {
  assert.match(textCreditConsumedNotice(previewAccount, "1 crédit texte consommé."), /Aucun crédit texte/);
  assert.match(imageCreditConsumedNotice(previewAccount, "1 crédit image consommé."), /Aucun crédit image/);
  assert.equal(
    textCreditConsumedNotice({ ...previewAccount, previewSimulation: false }, "1 crédit texte consommé."),
    "1 crédit texte consommé.",
  );
});

test("Preview success notices do not claim a library save unless persisted", () => {
  assert.doesNotMatch(textCreditConsumedNotice(previewAccount, "1 crédit texte consommé."), /enregistrée/);
  assert.match(
    textCreditConsumedNotice(previewAccount, "1 crédit texte consommé.", false),
    /n'a pas été enregistrée/,
  );
  assert.match(textCreditConsumedNotice(previewAccount, "1 crédit texte consommé.", true), /enregistrée/);
  assert.match(
    imageCreditConsumedNotice(previewAccount, "1 crédit image consommé.", false),
    /n'a pas été enregistrée/,
  );
});

test("account responses attach a server Preview simulation flag", async () => {
  const source = await readFile(new URL("./server/preview-account.ts", import.meta.url), "utf8");
  const accountSource = await readFile(new URL("./server/account-source.ts", import.meta.url), "utf8");
  assert.match(source, /isPreviewAiSpendLocked/);
  assert.match(accountSource, /withPreviewSimulation/);
});

test("Preview homepage copy does not invite Stripe checkout", async () => {
  const home = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(home, /Formules lisibles/);
  assert.match(home, /Aucun paiement n'est demandé pendant cette bêta Preview/);
});

test("Preview checkout and portal stay closed for testers", async () => {
  const checkout = await readFile(new URL("../app/api/billing/checkout/route.ts", import.meta.url), "utf8");
  const portal = await readFile(new URL("../app/api/billing/portal/route.ts", import.meta.url), "utf8");
  const pricing = await readFile(new URL("../components/pricing-grid.tsx", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("../app/dashboard/page.tsx", import.meta.url), "utf8");
  const settings = await readFile(new URL("../app/parametres/page.tsx", import.meta.url), "utf8");
  assert.match(checkout, /preview_checkout_disabled/);
  assert.match(portal, /preview_portal_disabled/);
  assert.match(pricing, /previewBeta/);
  assert.match(pricing, /aucun paiement/i);
  assert.match(dashboard, /Voir les formules/);
  assert.match(dashboard, /!account \? null/);
  assert.match(settings, /account && !account\.previewSimulation/);
  assert.match(settings, /Chargement du mode de génération/);
});

test("public copy does not oppose Preview simulations with rendu fictif", async () => {
  const files = [
    "../app/page.tsx",
    "../app/tarifs/page.tsx",
    "../app/aide/page.tsx",
    "../components/auth-shell.tsx",
    "../components/video/video-workspace.tsx",
    "../components/studio/video-storyboard.tsx",
    "../lib/catalog.ts",
  ];
  for (const rel of files) {
    const src = await readFile(new URL(rel, import.meta.url), "utf8");
    assert.doesNotMatch(src, /rendu fictif/i, rel);
  }
  const home = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const tarifs = await readFile(new URL("../app/tarifs/page.tsx", import.meta.url), "utf8");
  const auth = await readFile(new URL("../components/auth-shell.tsx", import.meta.url), "utf8");
  assert.match(home, /simulations/);
  assert.match(tarifs, /simulations/);
  assert.match(auth, /simulations/);
});

test("tarifs page renders offers in the static shell instead of a blocking loader", async () => {
  const tarifs = await readFile(new URL("../app/tarifs/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(tarifs, /Chargement des offres/);
  assert.match(tarifs, /<PricingGrid checkoutPending/);
  assert.match(tarifs, /Comparatif détaillé/);
});

test("verifier-email copy does not mention a local test page", async () => {
  const src = await readFile(new URL("../app/verifier-email/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /test local/i);
  assert.doesNotMatch(src, /Mode développement uniquement/);
  assert.match(src, /lien envoyé par e-mail/);
});

test("abonnements redirects to tarifs", async () => {
  const src = await readFile(new URL("../next.config.ts", import.meta.url), "utf8");
  assert.match(src, /source: "\/abonnements"/);
  assert.match(src, /destination: "\/tarifs"/);
});

test("history pages wait before claiming the library is empty", async () => {
  const creations = await readFile(new URL("../app/creations/page.tsx", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("../app/dashboard/page.tsx", import.meta.url), "utf8");
  assert.match(creations, /Chargement de l&apos;historique/);
  assert.match(creations, /!loaded \?/);
  assert.match(dashboard, /Chargement de l&apos;historique/);
  assert.match(dashboard, /creationsLoaded && creations\.length === 0/);
});
