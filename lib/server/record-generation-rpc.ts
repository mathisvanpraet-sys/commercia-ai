/**
 * PostgREST overload-safe wrappers for generation RPCs.
 *
 * Preview may expose BOTH:
 *   - record_generation(text,text,text,boolean)           — A2 Wave A
 *   - record_generation(text,text,text,boolean,uuid)      — Wave 7 org
 *
 * Omitting `p_establishment_id` then yields PGRST203 ambiguity.
 * Passing `p_establishment_id: null|uuid` selects the 5-arg overload.
 *
 * Production Wave A may expose ONLY the 4-arg form: the 5-arg call fails with
 * PGRST202 / "could not find the function", and we fall back to 4-arg args
 * (establishment is ignored on that schema — callers must not rely on it).
 *
 * Does NOT drop SQL overloads. Demo debit remains caller-controlled via p_demo.
 */

export type GenerationRpcArgs = {
  p_tool: string;
  p_title: string;
  p_content: string;
  p_demo: boolean;
};

export type EstablishmentAwareRpcArgs = GenerationRpcArgs & {
  p_establishment_id?: string | null;
};

type RpcErrorLike = {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
} | null;

type RpcClient = {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: RpcErrorLike }>;
};

function errorText(error: RpcErrorLike): string {
  if (!error) return "";
  return `${error.code ?? ""} ${error.message ?? ""} ${error.details ?? ""} ${error.hint ?? ""}`.toLowerCase();
}

/** True when PostgREST cannot match a function / named args (Wave A 4-arg only). */
export function isMissingRpcSignatureError(error: RpcErrorLike): boolean {
  const text = errorText(error);
  if (!text) return false;
  if (error?.code === "PGRST202") return true;
  return (
    text.includes("could not find the function") ||
    text.includes("does not exist") ||
    text.includes("no matches were found") ||
    text.includes("could not find a function")
  );
}

/** True when both 4-arg and 5-arg overloads confuse PostgREST. */
export function isRpcOverloadAmbiguityError(error: RpcErrorLike): boolean {
  const text = errorText(error);
  if (!text) return false;
  if (error?.code === "PGRST203") return true;
  return (
    text.includes("could not choose the best candidate function") ||
    text.includes("ambiguous")
  );
}

export function buildEstablishmentAwareRpcArgs(
  base: GenerationRpcArgs,
  establishmentId?: string | null,
): EstablishmentAwareRpcArgs {
  return {
    ...base,
    // Always include the 5th named arg so dual-overload Preview resolves to rg5.
    p_establishment_id: establishmentId ?? null,
  };
}

export function buildLegacyFourArgRpcArgs(base: GenerationRpcArgs): GenerationRpcArgs {
  return {
    p_tool: base.p_tool,
    p_title: base.p_title,
    p_content: base.p_content,
    p_demo: base.p_demo,
  };
}

/**
 * Call a debit RPC preferring the establishment-aware (5-arg) signature.
 * Falls back to 4-arg only when the schema has no 5-arg overload.
 */
export async function rpcEstablishmentAware(
  client: RpcClient,
  fnName: string,
  base: GenerationRpcArgs,
  establishmentId?: string | null,
): Promise<{ data: unknown; error: RpcErrorLike; signature: "5arg" | "4arg" }> {
  const fiveArg = buildEstablishmentAwareRpcArgs(base, establishmentId);
  const first = await client.rpc(fnName, fiveArg);
  if (!first.error) {
    return { data: first.data, error: null, signature: "5arg" };
  }

  // Dual-overload ambiguity should not happen when 5th arg is present; if it does, surface it.
  if (isRpcOverloadAmbiguityError(first.error)) {
    return { data: null, error: first.error, signature: "5arg" };
  }

  // Wave A (4-arg only): retry without establishment when we weren't requiring one.
  if (establishmentId == null && isMissingRpcSignatureError(first.error)) {
    const fourArg = buildLegacyFourArgRpcArgs(base);
    const second = await client.rpc(fnName, fourArg);
    return { data: second.data, error: second.error, signature: "4arg" };
  }

  return { data: null, error: first.error, signature: "5arg" };
}
