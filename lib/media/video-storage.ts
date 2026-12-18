import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "../server/supabase-admin.ts";

export const CREATION_VIDEOS_BUCKET = "creation-videos";
const SIGNED_URL_TTL_SECONDS = 60 * 30;
const FILE_SIZE_LIMIT = 104_857_600;

export function buildVideoObjectPath(userId: string, mime = "video/mp4") {
  const ext = mime === "video/webm" ? "webm" : "mp4";
  return `${userId}/${randomUUID()}.${ext}`;
}

export function isPrivateVideoStoragePath(path: string | null | undefined) {
  const p = (path ?? "").trim();
  if (!p) return false;
  if (p.startsWith("mock://") || p.startsWith("openai://") || p.startsWith("http")) return false;
  return p.includes("/") && !p.includes("..");
}

function storageErrorInfo(error: {
  message?: string;
  statusCode?: string | number;
  name?: string;
  error?: string;
}) {
  return {
    message: (error.message ?? "").slice(0, 180),
    statusCode: error.statusCode ?? null,
    name: error.name ?? null,
    code: typeof error.error === "string" ? error.error.slice(0, 80) : null,
  };
}

export async function ensureCreationVideosBucket(admin: SupabaseClient) {
  const existing = await admin.storage.getBucket(CREATION_VIDEOS_BUCKET);
  if (!existing.error && existing.data) {
    return { ok: true as const };
  }

  const created = await admin.storage.createBucket(CREATION_VIDEOS_BUCKET, {
    public: false,
    fileSizeLimit: FILE_SIZE_LIMIT,
    allowedMimeTypes: ["video/mp4", "video/webm"],
  });

  if (!created.error) return { ok: true as const };

  const msg = (created.error.message ?? "").toLowerCase();
  if (msg.includes("already exists") || msg.includes("duplicate") || msg.includes("resource already")) {
    return { ok: true as const };
  }

  console.error(
    "creation_videos_bucket_ensure_failed",
    JSON.stringify(storageErrorInfo(created.error)),
  );
  return { ok: false as const, error: created.error };
}

export async function uploadCreationVideo(input: {
  userId: string;
  bytes: Buffer;
  mime?: string;
}): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const mime = input.mime ?? "video/mp4";
  if (input.bytes.length < 32) {
    return { ok: false, error: "Fichier vidéo trop petit ou invalide." };
  }
  if (input.bytes.length > FILE_SIZE_LIMIT) {
    return { ok: false, error: "Fichier vidéo trop volumineux." };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return {
      ok: false,
      error:
        "Stockage vidéo indisponible (SUPABASE_SERVICE_ROLE_KEY ou URL Supabase manquante sur Preview).",
    };
  }

  const ensured = await ensureCreationVideosBucket(admin);
  if (!ensured.ok) {
    return {
      ok: false,
      error:
        "Le bucket creation-videos est inaccessible. Appliquez add-video-storage-v1.sql sur Preview.",
    };
  }

  const path = buildVideoObjectPath(input.userId, mime);
  const { error } = await admin.storage.from(CREATION_VIDEOS_BUCKET).upload(path, new Uint8Array(input.bytes), {
    contentType: mime,
    upsert: false,
    cacheControl: "3600",
  });

  if (error) {
    console.error("creation_video_upload_failed", JSON.stringify(storageErrorInfo(error)));
    return { ok: false, error: "Enregistrement du fichier vidéo impossible." };
  }

  return { ok: true, path };
}

export async function signCreationVideoUrl(
  supabase: SupabaseClient,
  path: string,
  options?: { ownerUserId?: string },
): Promise<string | null> {
  if (!isPrivateVideoStoragePath(path)) return null;
  if (options?.ownerUserId && !path.startsWith(`${options.ownerUserId}/`)) {
    return null;
  }
  const { data, error } = await supabase.storage
    .from(CREATION_VIDEOS_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    if (options?.ownerUserId && !path.startsWith(`${options.ownerUserId}/`)) {
      return null;
    }
    const admin = createSupabaseAdminClient();
    if (!admin) return null;
    if (!options?.ownerUserId) {
      console.error(
        "creation_video_sign_failed",
        JSON.stringify({ user: storageErrorInfo(error ?? {}), adminFallback: "refused_no_owner" }),
      );
      return null;
    }
    const fallback = await admin.storage
      .from(CREATION_VIDEOS_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (fallback.error || !fallback.data?.signedUrl) {
      console.error(
        "creation_video_sign_failed",
        JSON.stringify({
          user: storageErrorInfo(error ?? {}),
          admin: storageErrorInfo(fallback.error ?? {}),
        }),
      );
      return null;
    }
    return fallback.data.signedUrl;
  }
  return data.signedUrl;
}

export async function deleteCreationVideo(
  path: string,
  ownerUserId?: string,
): Promise<boolean> {
  if (!isPrivateVideoStoragePath(path)) return false;
  if (ownerUserId && !path.startsWith(`${ownerUserId}/`)) return false;
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { error } = await admin.storage.from(CREATION_VIDEOS_BUCKET).remove([path]);
  return !error;
}
