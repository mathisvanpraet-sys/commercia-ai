import assert from "node:assert/strict";
import test from "node:test";
import { parseImageContent, serializeImageContent } from "./image-content.ts";
import { IMAGE_FORMAT_OPTIONS, resolveImageFormat } from "./image-formats.ts";
import { buildImageAdPrompt } from "./image-prompt.ts";
import { isImageProviderConfigured } from "./openai-image.ts";

test("serialize / parse image creation payload", () => {
  const raw = serializeImageContent({
    kind: "image",
    path: "user/abc.png",
    format: "Instagram carré",
    mime: "image/png",
    width: 1024,
    height: 1024,
    style: "Minimaliste",
  });
  const parsed = parseImageContent(raw);
  assert.ok(parsed);
  assert.equal(parsed?.path, "user/abc.png");
  assert.equal(parsed?.format, "Instagram carré");
  assert.equal(parseImageContent("texte libre"), null);
});

test("formats map to OpenAI sizes", () => {
  assert.ok(IMAGE_FORMAT_OPTIONS.includes("Story"));
  assert.equal(resolveImageFormat("Story")?.size, "1024x1536");
  assert.equal(resolveImageFormat("Paysage")?.size, "1536x1024");
  assert.equal(resolveImageFormat("Instagram carré")?.size, "1024x1024");
  assert.equal(resolveImageFormat("inconnu"), null);
});

test("image prompt includes product and CTA", () => {
  const prompt = buildImageAdPrompt({
    produit: "Sac cabas",
    description: "Cuir français",
    prix: "89 €",
    texte: "-20 % aujourd'hui",
    format: "Instagram carré",
    style: "Promo flash",
  });
  assert.match(prompt, /Sac cabas/);
  assert.match(prompt, /-20 % aujourd'hui/);
  assert.match(prompt, /Promo commerciale|photorealistic|commercial advertising/i);
});

test("image styles resolve legacy aliases", async () => {
  const { resolveImageStyle, IMAGE_STYLE_OPTIONS } = await import("./image-formats.ts");
  assert.ok(IMAGE_STYLE_OPTIONS.includes("Gastronomie"));
  assert.match(resolveImageStyle("Promo flash").directive, /promotional|retail/i);
  assert.equal(resolveImageStyle("Minimaliste").label, "Minimaliste haut de gamme");
});

test("image provider config requires OPENAI_API_KEY", () => {
  const previous = process.env.OPENAI_API_KEY;
  const prevEnv = process.env.VERCEL_ENV;
  const prevUrl = process.env.SUPABASE_URL;
  const prevPublic = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.VERCEL_ENV = "production";
  process.env.SUPABASE_URL = "https://syptbvgoahwbhxqotmdr.supabase.co";
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.OPENAI_API_KEY;
  try {
    assert.equal(isImageProviderConfigured(), false);
    process.env.OPENAI_API_KEY = "sk-test-not-a-real-key-0123456789";
    assert.equal(isImageProviderConfigured(), true);
  } finally {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
    if (prevEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevEnv;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevPublic === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevPublic;
  }
});
