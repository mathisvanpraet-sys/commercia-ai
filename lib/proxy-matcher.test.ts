import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("proxy matcher protects Business pages marketing and etablissements", async () => {
  const src = await readFile(new URL("../proxy.ts", import.meta.url), "utf8");
  assert.match(src, /\/dashboard\/:path\*/);
  assert.match(src, /\/creations\/:path\*/);
  assert.match(src, /\/parametres\/:path\*/);
  assert.match(src, /\/outils\/:path\*/);
  assert.match(src, /\/marketing\/:path\*/);
  assert.match(src, /\/etablissements\/:path\*/);
  assert.match(src, /\/retours\/:path\*/);
  assert.match(src, /\/studio/);
  assert.match(src, /\/studio\/:path\*/);
  assert.match(src, /\/intelligence/);
  assert.match(src, /\/intelligence\/:path\*/);
  assert.match(src, /\/business/);
  assert.match(src, /\/business\/:path\*/);
});
