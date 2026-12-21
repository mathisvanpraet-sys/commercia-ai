import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  attachEstablishmentRpcArg,
  attachOrganizationRpcArg,
  attachRecordRpcScope,
  isOrgActiveBillingRpcEnabled,
} from "./record-generation-args.ts";

describe("attachEstablishmentRpcArg", () => {
  it("always sets id when provided", () => {
    const args: Record<string, unknown> = {};
    attachEstablishmentRpcArg(args, "11111111-1111-1111-1111-111111111111", {
      forcePreview: false,
    });
    assert.equal(args.p_establishment_id, "11111111-1111-1111-1111-111111111111");
  });

  it("sets null on Preview when id missing", () => {
    const args: Record<string, unknown> = {};
    attachEstablishmentRpcArg(args, null, { forcePreview: true });
    assert.equal(args.p_establishment_id, null);
  });

  it("omits on non-Preview when id missing", () => {
    const args: Record<string, unknown> = {};
    attachEstablishmentRpcArg(args, null, { forcePreview: false });
    assert.equal("p_establishment_id" in args, false);
  });
});

describe("attachOrganizationRpcArg", () => {
  it("omits p_organization_id until the SQL flag is enabled", () => {
    const args: Record<string, unknown> = { p_establishment_id: null };
    attachOrganizationRpcArg(args, "11111111-1111-4111-8111-111111111111", { forceEnabled: false });
    assert.equal("p_organization_id" in args, false);
  });

  it("sends establishment and organization together when enabled", () => {
    const args: Record<string, unknown> = {};
    attachOrganizationRpcArg(args, "11111111-1111-4111-8111-111111111111", {
      forceEnabled: true,
      forcePreview: true,
    });
    assert.equal(args.p_organization_id, "11111111-1111-4111-8111-111111111111");
    assert.equal(args.p_establishment_id, null);
  });

  it("sends null organization for a personal account when enabled", () => {
    const args: Record<string, unknown> = { p_establishment_id: null };
    attachOrganizationRpcArg(args, null, { forceEnabled: true, forcePreview: true });
    assert.equal(args.p_organization_id, null);
  });

  it("refuses a browser-forged organization identifier", () => {
    const args: Record<string, unknown> = { p_establishment_id: null };
    assert.throws(
      () => attachOrganizationRpcArg(args, "forged-org", { forceEnabled: true }),
      /server-resolved UUID/,
    );
    assert.equal("p_organization_id" in args, false);
  });
});

describe("attachRecordRpcScope", () => {
  it("keeps historical 5-arg calls while the flag stays off", () => {
    const args: Record<string, unknown> = {
      p_tool: "instagram",
      p_title: "t",
      p_content: "c",
      p_demo: false,
    };
    attachRecordRpcScope(
      args,
      {
        establishmentId: "11111111-1111-4111-8111-111111111111",
        organizationId: "22222222-2222-4222-8222-222222222222",
      },
      { forceEnabled: false, forcePreview: true },
    );
    assert.equal(args.p_establishment_id, "11111111-1111-4111-8111-111111111111");
    assert.equal("p_organization_id" in args, false);
  });

  it("prepares 6-arg compatibility without trusting a missing organization", () => {
    const args: Record<string, unknown> = {};
    attachRecordRpcScope(
      args,
      { establishmentId: null, organizationId: null },
      { forceEnabled: true, forcePreview: true },
    );
    assert.equal(args.p_establishment_id, null);
    assert.equal(args.p_organization_id, null);
  });
});

describe("ORG_ACTIVE_BILLING_RPC lock", () => {
  it("stays disabled unless the flag is exactly 1", () => {
    const previous = process.env.ORG_ACTIVE_BILLING_RPC;
    try {
      delete process.env.ORG_ACTIVE_BILLING_RPC;
      assert.equal(isOrgActiveBillingRpcEnabled(), false);
      process.env.ORG_ACTIVE_BILLING_RPC = "true";
      assert.equal(isOrgActiveBillingRpcEnabled(), false);
      process.env.ORG_ACTIVE_BILLING_RPC = "1";
      assert.equal(isOrgActiveBillingRpcEnabled(), true);
    } finally {
      if (previous === undefined) delete process.env.ORG_ACTIVE_BILLING_RPC;
      else process.env.ORG_ACTIVE_BILLING_RPC = previous;
    }
  });
});
