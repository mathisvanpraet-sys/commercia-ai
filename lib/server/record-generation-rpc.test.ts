import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildEstablishmentAwareRpcArgs,
  buildLegacyFourArgRpcArgs,
  isMissingRpcSignatureError,
  isRpcOverloadAmbiguityError,
  rpcEstablishmentAware,
} from "./record-generation-rpc.ts";

describe("record-generation-rpc PostgREST overload safety", () => {
  const base = {
    p_tool: "instagram",
    p_title: "Titre",
    p_content: "Contenu",
    p_demo: false as const,
  };

  it("always includes p_establishment_id (null or uuid) for 5-arg preference", () => {
    assert.deepEqual(buildEstablishmentAwareRpcArgs(base, null), {
      ...base,
      p_establishment_id: null,
    });
    assert.deepEqual(buildEstablishmentAwareRpcArgs(base, "11111111-1111-1111-1111-111111111111"), {
      ...base,
      p_establishment_id: "11111111-1111-1111-1111-111111111111",
    });
  });

  it("legacy 4-arg builder never includes establishment", () => {
    assert.deepEqual(buildLegacyFourArgRpcArgs(base), base);
    assert.equal("p_establishment_id" in buildLegacyFourArgRpcArgs(base), false);
  });

  it("detects missing signature and ambiguity errors", () => {
    assert.equal(isMissingRpcSignatureError({ code: "PGRST202", message: "x" }), true);
    assert.equal(
      isMissingRpcSignatureError({ message: "Could not find the function public.record_generation" }),
      true,
    );
    assert.equal(
      isRpcOverloadAmbiguityError({
        code: "PGRST203",
        message: "Could not choose the best candidate function",
      }),
      true,
    );
    assert.equal(isMissingRpcSignatureError({ message: "monthly quota reached" }), false);
  });

  it("uses 5-arg when available (no establishment)", async () => {
    const calls: Record<string, unknown>[] = [];
    const client = {
      async rpc(_fn: string, args: Record<string, unknown>) {
        calls.push(args);
        return { data: { used: 1 }, error: null };
      },
    };
    const result = await rpcEstablishmentAware(client, "record_generation", base, null);
    assert.equal(result.signature, "5arg");
    assert.equal(result.error, null);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].p_establishment_id, null);
    assert.equal(calls[0].p_demo, false);
  });

  it("falls back to 4-arg when 5-arg signature is missing (Wave A)", async () => {
    const calls: Record<string, unknown>[] = [];
    const client = {
      async rpc(_fn: string, args: Record<string, unknown>) {
        calls.push(args);
        if ("p_establishment_id" in args) {
          return {
            data: null,
            error: { code: "PGRST202", message: "Could not find the function" },
          };
        }
        return { data: { used: 2 }, error: null };
      },
    };
    const result = await rpcEstablishmentAware(client, "record_generation", base, null);
    assert.equal(result.signature, "4arg");
    assert.equal(result.error, null);
    assert.equal(calls.length, 2);
    assert.equal("p_establishment_id" in calls[1], false);
  });

  it("does not fall back to 4-arg when establishmentId is required", async () => {
    const client = {
      async rpc() {
        return {
          data: null,
          error: { code: "PGRST202", message: "Could not find the function" },
        };
      },
    };
    const result = await rpcEstablishmentAware(
      client,
      "record_generation",
      base,
      "11111111-1111-1111-1111-111111111111",
    );
    assert.equal(result.signature, "5arg");
    assert.ok(result.error);
  });

  it("passes through non-signature errors without retry", async () => {
    let calls = 0;
    const client = {
      async rpc() {
        calls += 1;
        return { data: null, error: { message: "monthly quota reached" } };
      },
    };
    const result = await rpcEstablishmentAware(client, "record_generation", base, null);
    assert.equal(calls, 1);
    assert.match(String(result.error?.message), /monthly quota/i);
  });
});
