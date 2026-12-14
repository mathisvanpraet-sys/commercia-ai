export type ImageCreationPayload = {
  kind: "image";
  path?: string;
  dataUrl?: string;
  format: string;
  mime: string;
  width: number;
  height: number;
  style?: string;
};

export function serializeImageContent(payload: ImageCreationPayload): string {
  return JSON.stringify(payload);
}

export function parseImageContent(content: string): ImageCreationPayload | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<ImageCreationPayload>;
    if (parsed.kind !== "image") return null;
    if (typeof parsed.format !== "string" || typeof parsed.mime !== "string") return null;
    if (typeof parsed.width !== "number" || typeof parsed.height !== "number") return null;
    if (parsed.path && typeof parsed.path !== "string") return null;
    if (parsed.dataUrl && typeof parsed.dataUrl !== "string") return null;
    if (!parsed.path && !parsed.dataUrl) return null;
    return {
      kind: "image",
      path: parsed.path,
      dataUrl: parsed.dataUrl,
      format: parsed.format,
      mime: parsed.mime,
      width: parsed.width,
      height: parsed.height,
      style: typeof parsed.style === "string" ? parsed.style : undefined,
    };
  } catch {
    return null;
  }
}

export function isImageCreationContent(content: string) {
  return parseImageContent(content) !== null;
}
