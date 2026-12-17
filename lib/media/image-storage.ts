import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "../server/supabase-admin.ts";

export const CREATION_IMAGES_BUCKET = "creation-images";
const SIGNED_URL_TTL_SECONDS = 60 * 60;
const FILE_SIZE_LIMIT = 5_242_880;

export function buildImageObjectPath(
  userId: string,
  mime: string,
  options?: { prefix?: "plv-bg" },
) {
  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
  if (options?.prefix === "plv-bg") {
    return `${userId}/plv-bg/${randomUUID()}.${ext}`;
  }
  return `${userId}/${randomUUID()}.${ext}`;
}

function storageErrorInfo(error: { message?: string; statusCode?: string | number; name?: string; error?: string }) {
  return {
    message: (error.message ?? "").slice(0, 180),
    statusCode: error.statusCode ?? null,
    name: error.name ?? null,
    code: typeof error.error === "string" ? error.error.slice(0, 80) : null,
  };
}

function isBucketMissing(error: { message?: string; statusCode?: string | number; error?: string }) {
  const message = `${error.message ?? ""} ${error.error ?? ""}`.toLowerCase();
  const status = String(error.statusCode ?? "");
  return (
    status === "404" ||
    message.includes("bucket not found") ||
    message.includes("nosuchbucket")
  );
}

/** Ensure private bucket exists (Preview may not have run the Storage SQL yet). */
export async function ensureCreationImagesBucket(admin: SupabaseClient) {
  const existing = await admin.storage.getBucket(CREATION_IMAGES_BUCKET);
  if (!existing.error && existing.data) {
    return { ok: true as const };
  }

  const created = await admin.storage.createBucket(CREATION_IMAGES_BUCKET, {
    public: false,
    fileSizeLimit: FILE_SIZE_LIMIT,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  });

  if (!created.error) {
    console.info(
      JSON.stringify({
        scope: "media.image_storage",
        event: "bucket_created",
        bucket: CREATION_IMAGES_BUCKET,
      }),
    );
    return { ok: true as const };
  }

  const msg = (created.error.message ?? "").toLowerCase();
  // Race: another instance created it between getBucket and createBucket.
  if (msg.includes("already exists") || msg.includes("duplicate") || msg.includes("resource already")) {
    return { ok: true as const };
  }

  console.error(
    "creation_images_bucket_ensure_failed",
    JSON.stringify(storageErrorInfo(created.error)),
  );
  return { ok: false as const, error: created.error };
}

export async function uploadCreationImage(input: {
  userId: string;
  bytes: Buffer;
  mime: string;
  prefix?: "plv-bg";
}): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return {
      ok: false,
      error:
        "Stockage images indisponible (SUPABASE_SERVICE_ROLE_KEY ou URL Supabase absente / non active sur ce déploiement).",
    };
  }

  const ensured = await ensureCreationImagesBucket(admin);
  if (!ensured.ok) {
    return {
      ok: false,
      error:
        "Le bucket creation-images est inaccessible. Vérifiez Storage (Preview/Production) et le service role runtime.",
    };
  }

  const path = buildImageObjectPath(input.userId, input.mime, { prefix: input.prefix });
  // Uint8Array is the most reliable body for Storage in Node/Vercel runtimes.
  const body = new Uint8Array(input.bytes);

  const { error } = await admin.storage.from(CREATION_IMAGES_BUCKET).upload(path, body, {
    contentType: input.mime,
    upsert: false,
    cacheControl: "3600",
  });

  if (error) {
    console.error("creation_image_upload_failed", JSON.stringify(storageErrorInfo(error)));
    if (isBucketMissing(error)) {
      return {
        ok: false,
        error:
          "Bucket creation-images introuvable. Appliquez add-image-creation-rpc.sql (Wave A) ou laissez l'API le créer via le service role.",
      };
    }
    return { ok: false, error: "Enregistrement du fichier image impossible." };
  }

  return { ok: true, path };
}

/** Reject path traversal / absolute paths before any Storage sign (incl. admin fallback). */
export function isSafeCreationImagePath(path: string): boolean {
  const p = path.trim();
  if (!p || p.length > 512) return false;
  if (p.includes("..") || p.startsWith("/") || p.includes("\\")) return false;
  // Expect `{userId}/...` (optional plv-bg subfolder).
  return /^[0-9a-f-]{8,}\/[A-Za-z0-9._/-]+$/i.test(p);
}

export async function signCreationImageUrl(
  supabase: SupabaseClient,
  path: string,
  options?: { ownerUserId?: string },
): Promise<string | null> {
  if (!isSafeCreationImagePath(path)) return null;
  // Admin fallback must never sign paths outside the caller's prefix.
  if (options?.ownerUserId && !path.startsWith(`${options.ownerUserId}/`)) {
    return null;
  }
  const { data, error } = await supabase.storage
    .from(CREATION_IMAGES_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    if (options?.ownerUserId && !path.startsWith(`${options.ownerUserId}/`)) {
      return null;
    }
    const admin = createSupabaseAdminClient();
    if (!admin) return null;
    // Without an owner constraint, refuse service-role signing (fail closed).
    if (!options?.ownerUserId) {
      console.error(
        "creation_image_sign_failed",
        JSON.stringify({ user: storageErrorInfo(error ?? {}), adminFallback: "refused_no_owner" }),
      );
      return null;
    }
    const fallback = await admin.storage
      .from(CREATION_IMAGES_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (fallback.error || !fallback.data?.signedUrl) {
      console.error(
        "creation_image_sign_failed",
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
