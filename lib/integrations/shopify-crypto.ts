import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * AES-256-GCM token encryption. Key = SHA-256 of SHOPIFY_TOKEN_ENCRYPTION_KEY (min 32 chars).
 * Server-only. Never log plaintext tokens.
 */
function keyBytes() {
  const raw = process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw || raw.length < 32) {
    throw new Error("SHOPIFY_TOKEN_ENCRYPTION_KEY manquante ou trop courte (min 32).");
  }
  return createHash("sha256").update(raw).digest();
}

export function encryptSecret(plaintext: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64url");
}

export function decryptSecret(payload: string) {
  const buf = Buffer.from(payload, "base64url");
  if (buf.length < 28) throw new Error("payload_invalide");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
