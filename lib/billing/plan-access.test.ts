import assert from "node:assert/strict";
import test from "node:test";
import { effectivePlan } from "./entitlements.ts";
import {
  IMAGE_QUOTAS,
  TEXT_QUOTAS,
  TOOL_ACCESS,
  VIDEO_QUOTAS,
  assertToolCallable,
  planAllows,
} from "./plan-access.ts";

const now = new Date("2026-12-14T16:00:00.000Z");
const graceFuture = "2026-12-21T15:42:02.000Z";
const gracePast = "2026-12-13T15:42:02.000Z";

test("Free — Instagram OK, promotions/visuels/plv/avis/calendrier/vidéos/shopify refusés", () => {
  assert.equal(assertToolCallable("free", "instagram").ok, true);
  assert.equal(assertToolCallable("free", "facebook").ok, true);
  assert.equal(assertToolCallable("free", "publications").ok, true);
  assert.equal(assertToolCallable("free", "descriptions").ok, true);
  assert.equal(assertToolCallable("free", "promotions").ok, false);
  const visuelsFree = assertToolCallable("free", "visuels");
  assert.equal(visuelsFree.ok, false);
  if (!visuelsFree.ok) assert.equal(visuelsFree.reason, "plan");
  const plvFree = assertToolCallable("free", "plv");
  assert.equal(plvFree.ok, false);
  if (!plvFree.ok) assert.equal(plvFree.reason, "plan");
  const avisFree = assertToolCallable("free", "avis");
  assert.equal(avisFree.ok, false);
  if (!avisFree.ok) assert.equal(avisFree.reason, "plan");
  assert.equal(assertToolCallable("free", "calendrier").ok, false);
  assert.equal(assertToolCallable("free", "videos").ok, false);
  assert.equal(assertToolCallable("free", "shopify").ok, false);
  assert.equal(TEXT_QUOTAS.free, 5);
  assert.equal(IMAGE_QUOTAS.free, 0);
  assert.equal(VIDEO_QUOTAS.free, 0);
});

test("Premium — promotions OK ; visuels OK ; plv OK ; avis OK ; calendrier/vidéos/shopify refusés ; images 20", () => {
  assert.equal(assertToolCallable("premium", "promotions").ok, true);
  assert.equal(assertToolCallable("premium", "tiktok").ok, true);
  const visuels = assertToolCallable("premium", "visuels");
  assert.equal(visuels.ok, true);
  if (visuels.ok) assert.equal(visuels.access.kind, "image");
  const plv = assertToolCallable("premium", "plv");
  assert.equal(plv.ok, true);
  if (plv.ok) assert.equal(plv.access.kind, "image");
  const avis = assertToolCallable("premium", "avis");
  assert.equal(avis.ok, true);
  if (avis.ok) assert.equal(avis.access.kind, "text");
  assert.equal(planAllows("premium", TOOL_ACCESS.visuels.minPlan), true);
  assert.equal(assertToolCallable("premium", "calendrier").ok, false);
  assert.equal(assertToolCallable("premium", "videos").ok, false);
  assert.equal(assertToolCallable("premium", "shopify").ok, false);
  assert.equal(IMAGE_QUOTAS.premium, 20);
  assert.equal(VIDEO_QUOTAS.premium, 0);
});

test("Pro — calendrier OK ; avis OK ; vidéos gated ops ; shopify refusé ; vidéo quota 5", () => {
  assert.equal(assertToolCallable("pro", "calendrier").ok, true);
  assert.equal(assertToolCallable("pro", "assistant").ok, true);
  assert.equal(assertToolCallable("pro", "avis").ok, true);
  const videos = assertToolCallable("pro", "videos");
  assert.equal(videos.ok, false);
  if (!videos.ok) assert.equal(videos.reason, "not_operational");
  assert.equal(planAllows("pro", TOOL_ACCESS.videos.minPlan), true);
  assert.equal(assertToolCallable("pro", "shopify").ok, false);
  assert.equal(VIDEO_QUOTAS.pro, 5);
  assert.equal(IMAGE_QUOTAS.pro, 50);
});

test("Business — shopify gated ops + quotas max + avis OK", () => {
  const shopify = assertToolCallable("business", "shopify");
  assert.equal(shopify.ok, false);
  if (!shopify.ok) assert.equal(shopify.reason, "not_operational");
  assert.equal(planAllows("business", TOOL_ACCESS.shopify.minPlan), true);
  assert.equal(assertToolCallable("business", "avis").ok, true);
  assert.equal(TEXT_QUOTAS.business, 1000);
  assert.equal(IMAGE_QUOTAS.business, 150);
  assert.equal(VIDEO_QUOTAS.business, 20);
});

test("Grâce active — droits du plan payant", () => {
  const plan = effectivePlan(
    { plan: "premium", stripeStatus: "past_due", graceExpiresAt: graceFuture },
    now,
  );
  assert.equal(plan, "premium");
  assert.equal(assertToolCallable(plan, "promotions").ok, true);
  assert.equal(assertToolCallable(plan, "avis").ok, true);
});

test("Grâce expirée — free", () => {
  const plan = effectivePlan(
    { plan: "premium", stripeStatus: "past_due", graceExpiresAt: gracePast },
    now,
  );
  assert.equal(plan, "free");
  assert.equal(assertToolCallable(plan, "promotions").ok, false);
  assert.equal(assertToolCallable(plan, "avis").ok, false);
});

test("operational false → assertToolCallable refuse même avec le bon plan", () => {
  assert.equal(TOOL_ACCESS.visuels.operational, true);
  assert.equal(TOOL_ACCESS.plv.operational, true);
  assert.equal(TOOL_ACCESS.avis.operational, true);
  for (const slug of ["videos", "shopify"] as const) {
    const access = TOOL_ACCESS[slug];
    assert.equal(access.operational, false);
    const result = assertToolCallable(access.minPlan, slug);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "not_operational");
  }
});

test("runtime readiness cannot unlock videos/shopify while TOOL_ACCESS.operational is false", () => {
  assert.equal(assertToolCallable("pro", "videos", { videos: true }).ok, false);
  assert.equal(assertToolCallable("business", "shopify", { shopify: true }).ok, false);
  assert.equal(assertToolCallable("pro", "shopify", { shopify: true }).ok, false);
  assert.equal(TOOL_ACCESS.videos.operational, false);
  assert.equal(TOOL_ACCESS.shopify.operational, false);
});

test("Pro et Business — plv autorisé avec quotas image du plan", () => {
  assert.equal(assertToolCallable("pro", "plv").ok, true);
  assert.equal(assertToolCallable("business", "plv").ok, true);
  assert.equal(IMAGE_QUOTAS.pro, 50);
  assert.equal(IMAGE_QUOTAS.business, 150);
});
