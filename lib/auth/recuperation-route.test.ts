import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("recuperation routes signup to /connexion and recovery to /reinitialiser", async () => {
  const src = await readFile(
    new URL("../../app/auth/recuperation/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(src, /type === "signup"/);
  assert.match(src, /\/connexion/);
  assert.match(src, /\/reinitialiser/);
  assert.match(src, /verifyOtp/);
  assert.match(src, /exchangeCodeForSession/);
  assert.match(src, /type: isSignup \? "signup" : "recovery"/);
});

test("reinitialiser posts password to /api/auth/reset with session", async () => {
  const page = await readFile(
    new URL("../../app/reinitialiser/page.tsx", import.meta.url),
    "utf8",
  );
  const reset = await readFile(
    new URL("../../app/api/auth/reset/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(page, /\/api\/auth\/reset/);
  assert.match(reset, /updateUser\(\{\s*password/);
  assert.match(reset, /getUser/);
});
