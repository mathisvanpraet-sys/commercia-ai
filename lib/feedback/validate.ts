export const FEEDBACK_KINDS = ["problem", "liked", "improvement"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export type FeedbackInput = {
  kind: FeedbackKind;
  body: string;
  pagePath: string | null;
};

export function parseFeedbackInput(input: unknown): { ok: true; value: FeedbackInput } | { ok: false; error: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Retour invalide." };
  }
  const source = input as Record<string, unknown>;
  const kind = typeof source.kind === "string" ? source.kind.trim() : "";
  if (!FEEDBACK_KINDS.includes(kind as FeedbackKind)) {
    return { ok: false, error: "Choisissez un type de retour : problème, point apprécié ou amélioration." };
  }
  const body = typeof source.body === "string" ? source.body.replace(/[\u0000-\u001F]/g, " ").trim() : "";
  if (body.length < 10 || body.length > 1000) {
    return { ok: false, error: "Écrivez un retour de 10 à 1000 caractères." };
  }
  const rawPath = typeof source.pagePath === "string" ? source.pagePath.trim() : "";
  let pagePath: string | null = null;
  if (rawPath) {
    if (!rawPath.startsWith("/") || rawPath.startsWith("//") || rawPath.includes("\\") || rawPath.length > 120) {
      return { ok: false, error: "Page de contexte invalide." };
    }
    pagePath = rawPath;
  }
  return { ok: true, value: { kind: kind as FeedbackKind, body, pagePath } };
}

export function feedbackKindLabel(kind: FeedbackKind) {
  if (kind === "problem") return "Un problème rencontré";
  if (kind === "liked") return "Une fonctionnalité appréciée";
  return "Une amélioration souhaitée";
}
