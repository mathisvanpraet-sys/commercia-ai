import type { ImageCreationPayload } from "../media/image-content.ts";
import type { PlvCreationMeta } from "./types.ts";

export type PlvImageCreationPayload = ImageCreationPayload & {
  plv?: PlvCreationMeta;
};

export function serializePlvContent(payload: PlvImageCreationPayload): string {
  return JSON.stringify(payload);
}

export function parsePlvContent(content: string): PlvImageCreationPayload | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<PlvImageCreationPayload>;
    if (parsed.kind !== "image") return null;
    if (typeof parsed.format !== "string" || typeof parsed.mime !== "string") return null;
    if (typeof parsed.width !== "number" || typeof parsed.height !== "number") return null;
    if (!parsed.path && !parsed.dataUrl) return null;
    return {
      kind: "image",
      path: typeof parsed.path === "string" ? parsed.path : undefined,
      dataUrl: typeof parsed.dataUrl === "string" ? parsed.dataUrl : undefined,
      format: parsed.format,
      mime: parsed.mime,
      width: parsed.width,
      height: parsed.height,
      style: typeof parsed.style === "string" ? parsed.style : undefined,
      plv: parsed.plv && typeof parsed.plv === "object" ? parsed.plv : undefined,
    };
  } catch {
    return null;
  }
}
