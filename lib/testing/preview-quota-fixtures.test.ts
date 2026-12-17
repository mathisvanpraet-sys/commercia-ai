import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ORG_ISOLATION_CASES,
  PREVIEW_QUOTA_FIXTURES,
  PREVIEW_SUPABASE_HOST,
  PROD_SUPABASE_HOST,
  assertPreviewOnlyHost,
  effectivePlanForFixture,
  fixtureEmail,
} from "./preview-quota-fixtures.ts";

describe("Preview quota fixtures (isolated, non-Production)", () => {
  it("defines paused, premium, org owner/editor/outsider blueprints", () => {
    for (const role of ["paused", "premium", "orgOwner", "orgEditor", "orgOutsider"] as const) {
      assert.ok(PREVIEW_QUOTA_FIXTURES[role]);
      assert.equal(PREVIEW_QUOTA_FIXTURES[role].role, role);
      assert.notEqual(PREVIEW_QUOTA_FIXTURES[role].emailDomain, "commercia-ai.com");
    }
  });

  it("paused premium resolves to free entitlements", () => {
    assert.equal(effectivePlanForFixture(PREVIEW_QUOTA_FIXTURES.paused), "free");
    assert.equal(effectivePlanForFixture(PREVIEW_QUOTA_FIXTURES.premium), "premium");
  });

  it("builds disposable Preview emails", () => {
    const email = fixtureEmail(PREVIEW_QUOTA_FIXTURES.orgEditor, "abc");
    assert.match(email, /^smoke-org-editor\+abc@commercia-preview\.test$/);
  });

  it("refuses Production host", () => {
    assert.doesNotThrow(() => assertPreviewOnlyHost(PREVIEW_SUPABASE_HOST));
    assert.doesNotThrow(() => assertPreviewOnlyHost(""));
    assert.throws(() => assertPreviewOnlyHost(PROD_SUPABASE_HOST), /Production/);
  });

  it("encodes org shared vs outsider isolation expectations", () => {
    const editorOk = ORG_ISOLATION_CASES.find(
      (c) => c.actor === "orgEditor" && c.targetEstablishmentOwnedBy === "orgOwner",
    );
    const outsider = ORG_ISOLATION_CASES.find(
      (c) => c.actor === "orgOutsider" && c.targetEstablishmentOwnedBy === "orgOwner",
    );
    assert.equal(editorOk?.expectAllowed, true);
    assert.equal(outsider?.expectAllowed, false);
  });
});
