import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { effectivePlan } from "../billing/entitlements.ts";
import { decideCheckoutSessionCompleted } from "../billing/webhook-logic.ts";

async function read(rel: string) {
  return readFile(new URL(`../../${rel}`, import.meta.url), "utf8");
}

test("avis and calendrier ignore a client demo flag for quota bypass", async () => {
  for (const rel of ["app/api/avis/route.ts", "app/api/calendrier/route.ts", "app/api/avis/assist/route.ts"]) {
    const src = await read(rel);
    assert.doesNotMatch(src, /body\?\.demo/);
    assert.doesNotMatch(src, /forceDemo/);
  }
});

test("assist routes apply the org generation gate", async () => {
  for (const rel of [
    "app/api/avis/assist/route.ts",
    "app/api/calendrier/assist/route.ts",
    "app/api/media/plv/assist/route.ts",
  ]) {
    const src = await read(rel);
    assert.match(src, /gateOrgGeneration/);
  }
  const gate = await read("lib/server/org-generation-gate.ts");
  assert.match(gate, /if \(!input\.adminClient\)/);
  assert.doesNotMatch(gate, /return \{ ok: true, organizationId: null \};\s*\}/);
});

test("account loader fail-closes media and org overlay errors", async () => {
  const src = await read("lib/supabase/account-record.ts");
  assert.match(src, /isMissingNamedRelation\(mediaResult\.error, "usage_media_months"\)/);
  assert.match(src, /if \(!admin\) \{\s*return \{ kind: "unreadable"/);
});

test("org caps fail closed when counts cannot be read", async () => {
  const src = await read("lib/server/org.ts");
  assert.match(src, /Lecture des places organisation impossible/);
  assert.match(src, /Lecture des établissements impossible/);
  assert.match(src, /Lecture des campagnes impossible/);
});

test("signup requires an 18+ confirmation", async () => {
  const route = await read("app/api/auth/register/route.ts");
  const form = await read("components/auth-form.tsx");
  assert.match(route, /ageConfirmed/);
  assert.match(form, /18 ans ou plus/);
});

test("incomplete Stripe status does not keep paid rights", () => {
  assert.equal(
    effectivePlan({ plan: "premium", stripeStatus: "incomplete", graceExpiresAt: null }),
    "free",
  );
});

test("checkout webhook rejects mismatched or non-UUID user ids", () => {
  const prices = {
    premium: "price_premium_test",
    pro: "price_pro_test",
    business: "price_business_test",
  };
  const mismatch = decideCheckoutSessionCompleted({
    paymentStatus: "paid",
    status: "complete",
    clientReferenceId: "11111111-1111-4111-8111-111111111111",
    metadataUserId: "22222222-2222-4222-8222-222222222222",
    customerId: "cus_1",
    subscriptionId: "sub_1",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(mismatch.action, "reject");
  if (mismatch.action === "reject") assert.equal(mismatch.reason, "user_id_mismatch");

  const invalid = decideCheckoutSessionCompleted({
    paymentStatus: "paid",
    status: "complete",
    clientReferenceId: "user-1",
    metadataUserId: "user-1",
    customerId: "cus_1",
    subscriptionId: "sub_1",
    subscriptionStatus: "active",
    priceId: prices.premium,
    prices,
  });
  assert.equal(invalid.action, "reject");
  if (invalid.action === "reject") assert.equal(invalid.reason, "invalid_user_id");
});

test("marketing header logout uses the session API", async () => {
  const src = await read("components/marketing-header.tsx");
  assert.match(src, /logoutAccount/);
  assert.doesNotMatch(src, /createSupabaseBrowserClient/);
});

test("preview AI lock probe requires cron auth", async () => {
  const src = await read("app/api/ops/preview-ai-lock/route.ts");
  assert.match(src, /authorizeCronRequest/);
});

test("generate rejects invalid JSON before account lookup", async () => {
  const src = await read("app/api/generate/route.ts");
  assert.match(src, /request\.json\(\)\.catch\(\(\) => null\)/);
  assert.match(src, /Requête invalide/);
});

test("legal drafts stay out of the public sitemap while noindex", async () => {
  const src = await read("app/sitemap.ts");
  assert.doesNotMatch(src, /mentions-legales/);
});
