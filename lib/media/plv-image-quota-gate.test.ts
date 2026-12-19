import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { IMAGE_QUOTAS, assertToolCallable } from "../billing/plan-access.ts";

test("Free plan cannot call visuels or plv (server assertToolCallable)", () => {
  assert.equal(assertToolCallable("free", "visuels").ok, false);
  assert.equal(assertToolCallable("free", "plv").ok, false);
  assert.equal(IMAGE_QUOTAS.free, 0);
});

test("Premium+ can call visuels/plv; image quotas match commercialization matrix", () => {
  assert.equal(assertToolCallable("premium", "visuels").ok, true);
  assert.equal(assertToolCallable("premium", "plv").ok, true);
  assert.equal(IMAGE_QUOTAS.premium, 20);
  assert.equal(IMAGE_QUOTAS.pro, 50);
  assert.equal(IMAGE_QUOTAS.business, 150);
});

test("PLV route only applies IMAGE_QUOTAS soft check on save, not background", async () => {
  const src = await readFile(new URL("../../app/api/media/plv/route.ts", import.meta.url), "utf8");
  assert.match(src, /requiresImageCredit = action === "save"/);
  assert.match(src, /requiresImageCredit && shouldConsumeImageQuota\(\) && imageUsed >= imageLimit/);
  assert.match(src, /Backgrounds do not debit image credits/);
  assert.match(src, /saveDemoCreationSupabase/);
});

test("image route: auth → plan gate → provider (Free sees Premium, not provider 503)", async () => {
  const src = await readFile(new URL("../../app/api/media/image/route.ts", import.meta.url), "utf8");
  const postIdx = src.indexOf("export async function POST");
  assert.ok(postIdx > 0);
  const body = src.slice(postIdx);
  const authIdx = body.indexOf("Connectez-vous pour générer un visuel");
  const gateIdx = body.indexOf("assertToolCallable");
  const providerIdx = body.indexOf("isImageProviderConfigured()");
  assert.ok(authIdx > 0 && gateIdx > 0 && providerIdx > 0);
  assert.ok(authIdx < gateIdx, "401 auth must run before plan gate");
  assert.ok(gateIdx < providerIdx, "plan gate must run before provider 503");
});
