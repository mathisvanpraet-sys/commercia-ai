export type RecordRpcError = {
  message?: string;
  code?: string;
};

export type ClassifiedRecordRpcError = {
  status: number;
  error: string;
  code?: string;
  kind:
    | "quota"
    | "plan"
    | "org_role"
    | "establishment"
    | "organization"
    | "auth"
    | "missing_function"
    | "unknown_tool"
    | "constraint"
    | "generic";
};

function textOf(error: RecordRpcError) {
  return (error.message ?? "").toLowerCase();
}

function codeOf(error: RecordRpcError) {
  return (error.code ?? "").toLowerCase();
}

/**
 * Map record_* RPC failures to stable HTTP contracts.
 * Quota/plan copy stays with the calling route; organization failures stay fail-closed.
 */
export function classifyRecordRpcError(
  error: RecordRpcError,
  fallback: string,
): ClassifiedRecordRpcError {
  const text = textOf(error);
  const code = codeOf(error);

  if (text.includes("monthly quota") || text.includes("admin test quota") || text.includes("monthly image quota") || text.includes("monthly video quota") || text.includes("image quota not available") || text.includes("video quota not available")) {
    return { status: 403, error: fallback, kind: "quota" };
  }
  if (text.includes("plan does not include")) {
    return { status: 403, error: fallback, kind: "plan" };
  }
  if (text.includes("org role cannot generate")) {
    return {
      status: 403,
      error: "Votre rôle dans l'organisation ne permet pas de générer du contenu.",
      kind: "org_role",
    };
  }
  if (text.includes("establishment not in organization") || text.includes("establishment requires")) {
    return {
      status: 400,
      error: "Établissement invalide pour cette organisation.",
      kind: "establishment",
    };
  }
  if (text.includes("organization selection required")) {
    return {
      status: 409,
      error: "Plusieurs organisations sont associées à ce compte. Sélectionnez l'organisation active.",
      code: "organization_selection_required",
      kind: "organization",
    };
  }
  if (
    text.includes("organization forbidden") ||
    text === "forbidden" ||
    text.includes("raise exception 'forbidden'") ||
    /(^|[^a-z])forbidden([^a-z]|$)/.test(text)
  ) {
    return {
      status: 403,
      error: "Cette organisation n'est pas accessible avec ce compte.",
      code: "organization_forbidden",
      kind: "organization",
    };
  }
  if (text.includes("organization suspended")) {
    return {
      status: 410,
      error: "Cette organisation est suspendue.",
      code: "organization_suspended",
      kind: "organization",
    };
  }
  if (text.includes("organization inaccessible")) {
    return {
      status: 404,
      error: "Cette organisation est inaccessible.",
      code: "organization_inaccessible",
      kind: "organization",
    };
  }
  if (text.includes("authentication required")) {
    return { status: 401, error: "Connectez-vous.", kind: "auth" };
  }
  if (text.includes("unknown tool")) {
    return {
      status: 400,
      error: "Cet outil n'est pas encore disponible sur la base. Vérifiez la configuration Supabase.",
      kind: "unknown_tool",
    };
  }
  if (text.includes("creations_tool_check") || text.includes("check constraint") || text.includes("violates check")) {
    return {
      status: 400,
      error: "Cet outil n'est pas accepté par la base de données. Vérifiez la contrainte des créations.",
      kind: "constraint",
    };
  }
  if (
    code === "pgrst202" ||
    code === "pgrst203" ||
    text.includes("could not find the function") ||
    text.includes("could not choose the best candidate function")
  ) {
    return {
      status: 503,
      error: "La fonction d'enregistrement est introuvable sur la base. Vérifiez les migrations Supabase.",
      kind: "missing_function",
    };
  }
  return { status: 400, error: fallback, kind: "generic" };
}
