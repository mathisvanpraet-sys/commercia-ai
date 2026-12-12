/**
 * Unit checks for Vague A security helpers (no secrets printed).
 * Run: node scripts/test-vague-a-security.mjs
 */

import assert from "node:assert/strict";

function isValidSupabaseHttpsUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.pathname !== "/" && parsed.pathname !== "") return false;
    if (parsed.search || parsed.hash) return false;
    const host = parsed.hostname.toLowerCase();
    return host.endsWith(".supabase.co") && host !== "supabase.co";
  } catch {
    return false;
  }
}

assert.equal(isValidSupabaseHttpsUrl("https://syptbvgoahwbhxqotmdr.supabase.co"), true);
assert.equal(isValidSupabaseHttpsUrl("https://abc.supabase.co"), true);
assert.equal(isValidSupabaseHttpsUrl("http://abc.supabase.co"), false);
assert.equal(isValidSupabaseHttpsUrl("https://evil.com"), false);
assert.equal(isValidSupabaseHttpsUrl("https://supabase.co"), false);
assert.equal(isValidSupabaseHttpsUrl("https://abc.supabase.co/extra"), false);

console.log("OK — Vague A URL validation");
