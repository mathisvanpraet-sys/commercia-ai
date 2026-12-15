/**
 * Video job ownership proofs.
 * In-memory map covers same-instance polls; HMAC proof survives serverless cold starts.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const owners = new Map<string, string>();

function ownerSecret() {
  return (
    process.env.VIDEO_JOB_OWNER_SECRET?.trim() ||
    process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "preview-video-owner-dev-only"
  );
}

export function signVideoJobOwner(jobId: string, userId: string) {
  const id = jobId.trim();
  const uid = userId.trim();
  if (!id || !uid) return "";
  return createHmac("sha256", ownerSecret()).update(`${id}:${uid}`).digest("base64url");
}

export function registerVideoJobOwner(jobId: string, userId: string) {
  const id = jobId.trim();
  const uid = userId.trim();
  if (!id || !uid) return;
  owners.set(id, uid);
}

export function assertVideoJobOwner(jobId: string, userId: string, proof?: string | null) {
  const id = jobId.trim();
  const uid = userId.trim();
  if (!id || !uid) return false;

  const token = typeof proof === "string" ? proof.trim() : "";
  if (token) {
    const expected = signVideoJobOwner(id, uid);
    if (!expected) return false;
    const a = Buffer.from(token);
    const b = Buffer.from(expected);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }

  const owner = owners.get(id);
  if (!owner) return false;
  return owner === uid;
}

/** Test helper */
export function resetVideoJobOwners() {
  owners.clear();
}
