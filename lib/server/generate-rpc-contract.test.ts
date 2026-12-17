import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { shouldConsumeGenerationQuota } from "../billing/demo-quota.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

describe("API generate / media RPC establishment contract", () => {
  const generate = read("app/api/generate/route.ts");
  const avis = read("app/api/avis/route.ts");
  const calendrier = read("app/api/calendrier/route.ts");
  const image = read("app/api/media/image/route.ts");
  const plv = read("app/api/media/plv/route.ts");
  const video = read("app/api/media/video/route.ts");
  const helper = read("lib/server/record-generation-rpc.ts");

  it("routes use rpcEstablishmentAware for non-admin debit RPCs", () => {
    for (const src of [generate, avis, calendrier, image, plv, video]) {
      assert.match(src, /rpcEstablishmentAware/);
    }
    assert.match(helper, /buildEstablishmentAwareRpcArgs/);
    assert.match(helper, /isMissingRpcSignatureError/);
    assert.match(helper, /Falls back to 4-arg/);
  });

  it("generate keeps demo without RPC debit and live p_demo false", () => {
    assert.match(generate, /shouldConsumeGenerationQuota/);
    assert.match(generate, /if \(!consumeQuota\) \{[\s\S]*saveDemoCreationSupabase/);
    assert.match(generate, /p_demo:\s*false/);
    assert.equal(shouldConsumeGenerationQuota({ demo: true }), false);
    assert.equal(shouldConsumeGenerationQuota({ demo: false }), true);
  });

  it("generate no longer omits establishment only when set (dual-overload safe)", () => {
    assert.doesNotMatch(
      generate,
      /if\s*\(!admin\s*&&\s*establishmentId\)\s*\{\s*rpcArgs\.p_establishment_id/,
    );
    assert.match(generate, /rpcEstablishmentAware\([\s\S]*establishmentId/);
  });

  it("with-establishment and without-establishment both go through the helper", () => {
    // Helper always sends p_establishment_id null|uuid first.
    assert.match(helper, /p_establishment_id:\s*establishmentId\s*\?\?\s*null/);
    assert.match(image, /rpcEstablishmentAware\([\s\S]*establishmentId/);
    assert.match(plv, /rpcEstablishmentAware\([\s\S]*establishmentId/);
    assert.match(video, /rpcEstablishmentAware\([\s\S]*null/);
  });
});
