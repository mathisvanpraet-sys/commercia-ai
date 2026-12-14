import { createHash, randomBytes } from "node:crypto";

/** Raw token for email/URL — never log. Store only sha256 hex. */
export function createInvitationToken() {
  const raw = randomBytes(32).toString("base64url");
  return { raw, hash: hashInvitationToken(raw) };
}

export function hashInvitationToken(raw: string) {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

export function normalizeInviteEmail(email: string) {
  return email.trim().toLowerCase();
}
