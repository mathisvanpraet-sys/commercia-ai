import { randomUUID } from "crypto";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import type { SupabaseClient } from "@supabase/supabase-js";

export const CREATION_IMAGES_BUCKET = "creation-images";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export function buildImageObjectPath(userId: string, mime: string) {
  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
  return `${userId}/${randomUUID()}.${ext}`;
}

export async function uploadCreationImage(input: {
  userId: string;
  bytes: Buffer;
  mime: string;
}): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { ok: false, error: "Stockage images indisponible (service role manquant)." };
  }
  const path = buildImageObjectPath(input.userId, input.mime);
  const { error } = await admin.storage.from(CREATION_IMAGES_BUCKET).upload(path, input.bytes, {
    contentType: input.mime,
    upsert: false,
  });
  if (error) {
    console.error("creation_image_upload_failed", error.message.slice(0, 180));
    return { ok: false, error: "Enregistrement du fichier image impossible." };
  }
  return { ok: true, path };
}

export async function signCreationImageUrl(
  supabase: SupabaseClient,
  path: string,
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(CREATION_IMAGES_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    const admin = createSupabaseAdminClient();
    if (!admin) return null;
    const fallback = await admin.storage
      .from(CREATION_IMAGES_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (fallback.error || !fallback.data?.signedUrl) return null;
    return fallback.data.signedUrl;
  }
  return data.signedUrl;
}
