import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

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
  assert.match(reset, /createSupabaseRouteClient/);
});
