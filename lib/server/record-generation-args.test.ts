import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attachEstablishmentRpcArg } from "./record-generation-args";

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
