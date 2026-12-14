import type { AvisCreationPayload } from "./types.ts";

export function serializeAvisContent(payload: AvisCreationPayload): string {
  return JSON.stringify(payload);
}

export function parseAvisContent(content: string): AvisCreationPayload | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<AvisCreationPayload>;
    if (parsed.kind !== "avis-assistant") return null;
    if (!parsed.input || !parsed.analysis || !Array.isArray(parsed.responses)) return null;
    return {
      kind: "avis-assistant",
      version: 1,
      input: parsed.input,
      analysis: parsed.analysis,
      responses: parsed.responses,
      selectedResponseId:
        typeof parsed.selectedResponseId === "string" ? parsed.selectedResponseId : undefined,
      editedResponse: typeof parsed.editedResponse === "string" ? parsed.editedResponse : undefined,
    };
  } catch {
    return null;
  }
}

export function isAvisCreationContent(content: string) {
  return parseAvisContent(content) !== null;
}
