/**
 * Local unit checks for admin allowlist logic (no secrets printed).
 * Run: node scripts/test-admin-mode.mjs
 */

import assert from "node:assert/strict";

function parseAdminUserIds(raw) {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter((value) => value.length > 0)
  );
}

function isAdminUserIdAllowlisted(userId, envRaw) {
  const id = userId.trim().toLowerCase();
  if (!id) return false;
  return parseAdminUserIds(envRaw).has(id);
}

function isVerifiedAdmin(userId, role, envRaw) {
  return role === "admin" && isAdminUserIdAllowlisted(userId, envRaw);
}

const ownerId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const otherId = "11111111-2222-3333-4444-555555555555";
const env = `${ownerId}, `;

assert.equal(isVerifiedAdmin(ownerId, "admin", env), true, "owner+admin+allowlist");
assert.equal(isVerifiedAdmin(ownerId, "member", env), false, "owner without DB role");
assert.equal(isVerifiedAdmin(otherId, "admin", env), false, "foreign UUID even with role");
assert.equal(isVerifiedAdmin(otherId, "member", env), false, "classic member");
assert.equal(isVerifiedAdmin(ownerId, "admin", ""), false, "empty allowlist");
assert.equal(isVerifiedAdmin(ownerId.toUpperCase(), "admin", env), true, "UUID case-insensitive");

console.log("OK — admin allowlist: member blocked, owner needs env UUID + role=admin");
