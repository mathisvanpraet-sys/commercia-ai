type RpcError = { message?: string; code?: string };

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: RpcError | null }>;
};

function errorText(error: RpcError | null | undefined) {
  return `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
}

export function isRecordRpcOverloadRetryable(error: RpcError | null | undefined) {
  if (!error) return false;
  const text = errorText(error);
  const code = (error.code ?? "").toLowerCase();
  if (text.includes("organization selection required")) return false;
  if (text.includes("organization forbidden")) return false;
  if (text.includes("monthly quota") || text.includes("plan does not include")) return false;
  return (
    code === "pgrst202" ||
    code === "pgrst203" ||
    text.includes("could not find the function") ||
    text.includes("could not choose the best candidate function")
  );
}

/** Next narrower/disambiguated arg set, or null when no safe retry remains. */
export function nextRecordRpcFallbackArgs(
  args: Record<string, unknown>,
  error: RpcError | null | undefined,
): Record<string, unknown> | null {
  if (!isRecordRpcOverloadRetryable(error)) return null;
  const next = { ...args };
  const text = errorText(error);
  const ambiguous =
    (error?.code ?? "").toLowerCase() === "pgrst203" ||
    text.includes("could not choose the best candidate function");

  if ("p_organization_id" in next && !ambiguous) {
    delete next.p_organization_id;
    if (!("p_establishment_id" in next)) next.p_establishment_id = null;
    return next;
  }

  if (!("p_establishment_id" in next)) {
    next.p_establishment_id = null;
    return next;
  }

  if (ambiguous && !("p_organization_id" in next)) {
    next.p_organization_id = null;
    return next;
  }

  if ("p_organization_id" in next) {
    delete next.p_organization_id;
    return next;
  }

  return null;
}

/**
 * Call record_* RPCs with a 6-arg → 5-arg → disambiguated retry.
 * Never retries quota, plan, or organization authorization failures.
 */
export async function callRecordRpc(
  supabase: RpcClient,
  fn: string,
  args: Record<string, unknown>,
) {
  let current = { ...args };
  let last = await supabase.rpc(fn, current);
  for (let attempt = 0; attempt < 3 && last.error; attempt += 1) {
    const fallback = nextRecordRpcFallbackArgs(current, last.error);
    if (!fallback) break;
    current = fallback;
    last = await supabase.rpc(fn, current);
  }
  return last;
}
