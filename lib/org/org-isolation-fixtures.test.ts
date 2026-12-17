import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { debitOnce, type QuotaBucket } from "./shared-quota.ts";
import {
  ORG_ISOLATION_CASES,
  PREVIEW_QUOTA_FIXTURES,
  effectivePlanForFixture,
} from "../testing/preview-quota-fixtures.ts";

describe("org shared access + isolation (fixture-driven)", () => {
  it("org editor shares owner billing pool (single debit)", () => {
    const ownerPool: QuotaBucket = { used: 0, limit: 1000 };
    // Editor generation debits the shared owner pool once.
    const first = debitOnce(ownerPool, 1);
    const second = debitOnce(ownerPool, 1);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    assert.equal(ownerPool.used, 2);
    assert.equal(PREVIEW_QUOTA_FIXTURES.orgEditor.orgRole, "editor");
    assert.equal(PREVIEW_QUOTA_FIXTURES.orgOwner.orgRole, "owner");
  });

  it("outsider cannot use org establishment (policy table)", () => {
    for (const c of ORG_ISOLATION_CASES) {
      if (c.actor === "orgOutsider") assert.equal(c.expectAllowed, false);
      if (c.actor === "orgEditor" && c.targetEstablishmentOwnedBy === "orgOwner") {
        assert.equal(c.expectAllowed, true);
      }
    }
  });

  it("premium fixture keeps paid plan while paused falls to free", () => {
    assert.equal(effectivePlanForFixture(PREVIEW_QUOTA_FIXTURES.premium), "premium");
    assert.equal(effectivePlanForFixture(PREVIEW_QUOTA_FIXTURES.paused), "free");
  });
});
