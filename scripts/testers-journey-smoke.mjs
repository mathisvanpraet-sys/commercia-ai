#!/usr/bin/env node
/**
 * Public smoke for first-tester journey (no auth cookies, no OpenAI spend, no emails).
 * Usage: node scripts/testers-journey-smoke.mjs [baseUrl]
 * Default base: https://commercia-ai-one.vercel.app
 */
const base = (process.argv[2] || "https://commercia-ai-one.vercel.app").replace(/\/$/, "");

async function get(path) {
  const res = await fetch(`${base}${path}`, { redirect: "manual" });
  const text = await res.text();
  const title = (text.match(/<title>([^<]*)<\/title>/i) || [, ""])[1];
  return { status: res.status, location: res.headers.get("location"), title, len: text.length };
}

async function postJson(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const steps = [];
function mark(name, ok, detail = {}) {
  steps.push({ name, ok: Boolean(ok), ...detail });
  const icon = ok ? "PASS" : "FAIL";
  console.log(`${icon} ${name}`, JSON.stringify(detail));
}

const home = await get("/");
mark("home_200", home.status === 200, { status: home.status, title: home.title });

const tarifs = await get("/tarifs");
mark("tarifs_200", tarifs.status === 200 && /tarif/i.test(tarifs.title), {
  status: tarifs.status,
  title: tarifs.title,
});

const inscription = await get("/inscription");
mark("inscription_200", inscription.status === 200, { status: inscription.status });

const connexion = await get("/connexion");
mark("connexion_200", connexion.status === 200, { status: connexion.status });

const forgot = await get("/mot-de-passe-oublie");
mark("forgot_page_200", forgot.status === 200, { status: forgot.status });

for (const path of ["/dashboard", "/creations", "/parametres", "/outils/instagram"]) {
  const hit = await get(path);
  const redirected =
    hit.status >= 300 &&
    hit.status < 400 &&
    typeof hit.location === "string" &&
    hit.location.includes("/connexion");
  mark(`private_redirect_${path}`, redirected || hit.status === 401, {
    status: hit.status,
    location: hit.location,
  });
}

const forgotApi = await postJson("/api/auth/forgot", { email: "smoke-nonclient@example.com" });
mark(
  "forgot_api_blocked_or_accepted",
  forgotApi.status === 503 || forgotApi.status === 200 || forgotApi.status === 429,
  {
    status: forgotApi.status,
    via: forgotApi.json?.via ?? null,
    hasError: Boolean(forgotApi.json?.error),
  },
);

const imageUnauth = await postJson("/api/media/image", {
  tool: "visuels",
  fields: { produit: "Test", format: "1:1", style: "photo" },
});
mark("image_unauth_401", imageUnauth.status === 401, { status: imageUnauth.status });

const generateUnauth = await postJson("/api/generate", {
  tool: "instagram",
  fields: { sujet: "Test smoke" },
});
mark("generate_unauth_401", generateUnauth.status === 401, { status: generateUnauth.status });

const failed = steps.filter((s) => !s.ok);
console.log(
  JSON.stringify(
    {
      base,
      passed: steps.filter((s) => s.ok).length,
      failed: failed.length,
      failures: failed.map((s) => s.name),
    },
    null,
    2,
  ),
);
process.exit(failed.length ? 1 : 0);
