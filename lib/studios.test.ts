import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TEXT_QUOTAS, IMAGE_QUOTAS, VIDEO_QUOTAS } from "./billing/plan-access.ts";
import { PROPOSED_PLAN_POSITIONING, STUDIOS, studioUnlocked } from "./studios.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("studios keep frozen quotas and paid-only visual tools", () => {
  assert.equal(TEXT_QUOTAS.free, 5);
  assert.equal(IMAGE_QUOTAS.free, 0);
  assert.equal(VIDEO_QUOTAS.pro, 5);
  const design = STUDIOS.find((studio) => studio.id === "design");
  const video = STUDIOS.find((studio) => studio.id === "video");
  assert.equal(design?.minPlan, "premium");
  assert.equal(video?.minPlan, "pro");
  assert.equal(studioUnlocked("free", design!), false);
  assert.equal(studioUnlocked("premium", design!), true);
  assert.equal(PROPOSED_PLAN_POSITIONING.free.studios.includes("design"), false);
});

test("primary navigation no longer centers standalone text generators", () => {
  const nav = readFileSync(join(root, "lib/navigation.ts"), "utf8");
  assert.match(nav, /STUDIOS/);
  assert.match(nav, /studio\.href/);
  assert.ok(STUDIOS.some((studio) => studio.href === "/studio/design"));
  assert.ok(STUDIOS.some((studio) => studio.href === "/studio/campaigns"));
  assert.doesNotMatch(nav, /toolSlugs:\s*\[[^\]]*instagram/);
  assert.match(nav, /videos/);
  assert.match(nav, /shopify/);
});

test("design and PLV studios embed real workspaces, not only navigation cards", () => {
  const workspace = readFileSync(join(root, "components/studio/studio-workspace.tsx"), "utf8");
  const design = readFileSync(join(root, "components/studio/design-workspace.tsx"), "utf8");
  const plv = readFileSync(join(root, "components/plv/plv-workspace.tsx"), "utf8");
  const campaigns = readFileSync(join(root, "components/studio/campaign-builder.tsx"), "utf8");
  const business = readFileSync(join(root, "components/business/business-center.tsx"), "utf8");
  assert.match(workspace, /DesignWorkspace/);
  assert.match(workspace, /PlvWorkspace/);
  assert.match(workspace, /fetchAccountDetailed/);
  assert.match(workspace, /if \(!account\)/);
  assert.doesNotMatch(workspace, /account && !studioUnlocked/);
  assert.match(business, /fetchAccountDetailed/);
  assert.match(business, /if \(!account\)/);
  assert.doesNotMatch(business, /account && !studioUnlocked/);
  assert.match(design, /Télécharger le PNG/);
  assert.match(design, /Aucune image IA n(?:'|\&apos;)est générée ici/);
  assert.match(plv, /Composer sans IA/);
  assert.match(campaigns, /Enregistrer la campagne/);
  assert.match(campaigns, /Campaign Studio s(?:'|\&apos;)enregistre à partir de Premium/);
});

test("homepage presents studios and keeps Preview payment copy", () => {
  const home = readFileSync(join(root, "app/page.tsx"), "utf8");
  assert.match(home, /Toute la puissance du marketing de votre commerce/);
  assert.match(home, /STUDIOS/);
  assert.match(home, /Formules lisibles/);
  assert.doesNotMatch(home, /Des textes prêts à coller/);
});
