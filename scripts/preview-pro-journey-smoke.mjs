/**
 * Preview-only Pro journey smoke. Simulations only. Never prints secrets.
 *
 *   PREVIEW_DEPLOYMENT_URL=https://....vercel.app node scripts/preview-pro-journey-smoke.mjs
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DEPLOYMENT = (process.env.PREVIEW_DEPLOYMENT_URL || "").trim();
const PRO_CREDS = join(tmpdir(), "cmai-pro-fixture.json");
const OTHER_CREDS = join(tmpdir(), "cmai-cross-b-creds.json");
const WORK = mkdtempSync(join(tmpdir(), "cmai-pro-smoke-"));

function die(msg) {
  console.error(JSON.stringify({ ok: false, error: msg }));
  process.exit(1);
}

if (!DEPLOYMENT) die("PREVIEW_DEPLOYMENT_URL required");
if (/syptbvgoahwbhxqotmdr|commercia-ai-one|commercia-ai\.com/i.test(DEPLOYMENT)) {
  die("refusing Production-looking deployment URL");
}
if (!/^https:\/\/.+\.vercel\.app\/?$/i.test(DEPLOYMENT)) {
  die("deployment must be a vercel.app Preview URL");
}
if (!existsSync(PRO_CREDS)) die("missing Pro fixture creds");

function vercelCurl(path, { method = "GET", data, jar } = {}) {
  const bodyFile = join(WORK, `b-${Math.random().toString(16).slice(2)}.json`);
  const outFile = join(WORK, `o-${Math.random().toString(16).slice(2)}.txt`);
  if (data !== undefined) writeFileSync(bodyFile, JSON.stringify(data));
  const args = [
    "--yes",
    "vercel",
    "curl",
    path,
    "--deployment",
    DEPLOYMENT,
    "--yes",
    "--",
    "--silent",
    "--show-error",
    "--request",
    method,
    "--cookie",
    jar,
    "--cookie-jar",
    jar,
    "--output",
    outFile,
    "--write-out",
    "%{http_code}",
  ];
  if (data !== undefined) {
    args.push("--header", "Content-Type: application/json");
    args.push("--data-binary", `@${bodyFile}`);
  }
  const res = spawnSync("npx", args, {
    encoding: "utf8",
    shell: true,
    cwd: process.cwd(),
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  const combined = `${res.stdout || ""}\n${res.stderr || ""}`.trim();
  const codeMatch =
    combined.match(/(?:^|\D)([1-5]\d{2})\s*$/) ||
    combined.match(/\b([1-5]\d{2})\b(?![\s\S]*\b[1-5]\d{2}\b)/);
  let status = codeMatch ? Number(codeMatch[1]) : 0;
  const looksSuccess =
    Boolean(json) &&
    (json.account ||
      json.content ||
      json.result ||
      json.creation ||
      json.creations ||
      json.calendar ||
      json.posts ||
      json.imageUrl ||
      json.kind === "image" ||
      json.demo === true ||
      json.ok === true);
  if (!status && looksSuccess) status = 200;
  if (!status && typeof json?.error === "string") {
    status = /administrateur peut modifier l'offre/i.test(json.error) ? 403 : 400;
  }
  return { status, json, body: body.slice(0, 280) };
}

function jar(name) {
  const path = join(WORK, `${name}.txt`);
  writeFileSync(path, "");
  return path;
}

const pro = JSON.parse(readFileSync(PRO_CREDS, "utf8"));
const report = { deployment: DEPLOYMENT, passwordPrinted: false, cases: {} };
const proJar = jar("pro");

{
  const r = vercelCurl("/api/ops/preview-ai-lock", { jar: proJar });
  report.cases.aiLock = {
    pass: r.status === 200 && r.json?.previewAiSpendLocked === true && r.json?.liveOpenAiAllowed === false,
    status: r.status,
    locked: r.json?.previewAiSpendLocked ?? null,
  };
}

{
  const r = vercelCurl("/api/auth/login", {
    method: "POST",
    jar: proJar,
    data: { email: pro.email, password: pro.password },
  });
  const account = r.json?.account;
  report.cases.loginPro = {
    pass:
      r.status === 200 &&
      account?.plan === "pro" &&
      account?.quotas?.text?.limit === 300 &&
      account?.quotas?.images?.limit === 50 &&
      account?.quotas?.videos?.limit === 5,
    status: r.status,
    plan: account?.plan ?? null,
    textLimit: account?.quotas?.text?.limit ?? null,
    imageLimit: account?.quotas?.images?.limit ?? null,
    videoLimit: account?.quotas?.videos?.limit ?? null,
    textUsed: account?.quotas?.text?.used ?? null,
    imageUsed: account?.quotas?.images?.used ?? null,
    videoUsed: account?.quotas?.videos?.used ?? null,
  };
}

const before = vercelCurl("/api/account", { jar: proJar });
const beforeUsed = {
  text: before.json?.account?.quotas?.text?.used ?? before.json?.account?.used ?? null,
  images: before.json?.account?.quotas?.images?.used ?? null,
  videos: before.json?.account?.quotas?.videos?.used ?? null,
};

{
  const r = vercelCurl("/api/generate", {
    method: "POST",
    jar: proJar,
    data: {
      tool: "instagram",
      fields: {
        commerce: "Commerce Test Pro",
        sujet: "Arrivage de test Preview",
        style: "Chaleureux",
      },
    },
  });
  report.cases.instagramSim = {
    pass: r.status === 200 && (typeof r.json?.result === "string" || typeof r.json?.content === "string" || Boolean(r.json?.creation)),
    status: r.status,
    demo: r.json?.demo ?? r.json?.creation?.demo ?? null,
    error: typeof r.json?.error === "string" ? r.json.error.slice(0, 140) : null,
  };
}

{
  const r = vercelCurl("/api/generate", {
    method: "POST",
    jar: proJar,
    data: {
      tool: "assistant",
      fields: {
        commerce: "Commerce Test Pro",
        activite: "Commerce de quartier",
        objectif: "Faire venir en boutique",
        besoin: "Préparer une semaine de publications de test",
        temps: "2 heures",
      },
    },
  });
  report.cases.assistantPro = {
    pass: r.status === 200,
    status: r.status,
    error: typeof r.json?.error === "string" ? r.json.error.slice(0, 140) : null,
  };
}

{
  const r = vercelCurl("/api/calendrier", {
    method: "POST",
    jar: proJar,
    data: {
      brief: {
        companyName: "Commerce Test Pro",
        sector: "Commerce indépendant",
        audience: "Clientèle locale",
        networks: ["Instagram"],
        goals: "Tester le calendrier Preview",
        frequency: "3 posts / semaine",
        promotions: "",
        events: "",
        startDate: "2026-12-21",
      },
    },
  });
  report.cases.calendarPro = {
    pass: r.status === 200,
    status: r.status,
    error: typeof r.json?.error === "string" ? r.json.error.slice(0, 140) : null,
  };
}

{
  const r = vercelCurl("/api/media/image", {
    method: "POST",
    jar: proJar,
    data: {
      tool: "visuels",
      fields: {
        commerce: "Commerce Test Pro",
        produit: "Produit test",
        description: "Article de démonstration Preview",
        prix: "9 €",
        promo: "",
        date: "",
        texte: "Essai Preview",
        couleurs: "Bleu",
        ambiance: "Simple",
        public: "Clientèle locale",
        format: "Instagram carré",
        style: "Photo produit réaliste",
      },
    },
  });
  report.cases.imageSim = {
    pass: r.status === 200,
    status: r.status,
    error: typeof r.json?.error === "string" ? r.json.error.slice(0, 140) : null,
  };
}

{
  const r = vercelCurl("/api/media/video", {
    method: "POST",
    jar: proJar,
    data: { action: "create", tool: "videos", fields: { sujet: "Test vidéo" } },
  });
  report.cases.videoBlocked = {
    pass: r.status === 403 || r.status === 400 || r.status === 503,
    status: r.status,
    error: typeof r.json?.error === "string" ? r.json.error.slice(0, 160) : null,
  };
}

{
  const org = vercelCurl("/api/org", { jar: proJar });
  const establishments = vercelCurl("/api/establishments", { jar: proJar });
  const campaigns = vercelCurl("/api/marketing/campaigns", { jar: proJar });
  report.cases.businessDenied = {
    pass: org.status === 403 && establishments.status === 403 && campaigns.status === 403,
    org: org.status,
    establishments: establishments.status,
    campaigns: campaigns.status,
  };
}

{
  const creations = vercelCurl("/api/creations", { jar: proJar });
  const settings = vercelCurl("/parametres", { jar: proJar });
  report.cases.historyAndSettings = {
    pass: creations.status === 200 && (settings.status === 200 || settings.status === 307 || settings.status === 308),
    creations: creations.status,
    settings: settings.status,
    creationCount: Array.isArray(creations.json?.creations) ? creations.json.creations.length : null,
  };
}

const after = vercelCurl("/api/account", { jar: proJar });
report.cases.quotasNotDebited = {
  pass:
    (after.json?.account?.quotas?.text?.used ?? after.json?.account?.used) === beforeUsed.text &&
    after.json?.account?.quotas?.images?.used === beforeUsed.images &&
    after.json?.account?.quotas?.videos?.used === beforeUsed.videos &&
    after.json?.account?.plan === "pro",
  before: beforeUsed,
  after: {
    text: after.json?.account?.quotas?.text?.used ?? after.json?.account?.used ?? null,
    images: after.json?.account?.quotas?.images?.used ?? null,
    videos: after.json?.account?.quotas?.videos?.used ?? null,
    textLimit: after.json?.account?.quotas?.text?.limit ?? null,
    imageLimit: after.json?.account?.quotas?.images?.limit ?? null,
    videoLimit: after.json?.account?.quotas?.videos?.limit ?? null,
  },
};

if (existsSync(OTHER_CREDS)) {
  const other = JSON.parse(readFileSync(OTHER_CREDS, "utf8"));
  const otherJar = jar("other");
  const login = vercelCurl("/api/auth/login", {
    method: "POST",
    jar: otherJar,
    data: { email: other.email, password: other.password || other.newPassword },
  });
  const otherCreations = vercelCurl("/api/creations", { jar: otherJar });
  const proCreations = vercelCurl("/api/creations", { jar: proJar });
  const otherIds = new Set((otherCreations.json?.creations || []).map((c) => c.id));
  const leak = (proCreations.json?.creations || []).some((c) => otherIds.has(c.id));
  report.cases.isolation = {
    pass: login.status === 200 && otherCreations.status === 200 && leak === false,
    otherLogin: login.status,
    leak,
  };
} else {
  report.cases.isolation = { pass: false, error: "missing_other_fixture" };
}

{
  const planPatch = vercelCurl("/api/account/plan", { method: "POST", jar: proJar, data: { plan: "business" } });
  report.cases.planSelfChangeDenied = {
    pass: planPatch.status === 403,
    status: planPatch.status,
  };
}

{
  const logout = vercelCurl("/api/auth/logout", { method: "POST", jar: proJar });
  const denied = vercelCurl("/api/account", { jar: proJar });
  report.cases.logout = {
    pass: (logout.status === 200 || logout.status === 0) && (denied.status === 401 || !denied.json?.account),
    logout: logout.status,
    after: denied.status,
  };
}

const cases = Object.values(report.cases);
report.summary = {
  pass: cases.filter((c) => c.pass).length,
  fail: cases.filter((c) => !c.pass).length,
  total: cases.length,
};
console.log(JSON.stringify(report, null, 2));
process.exit(report.summary.fail === 0 ? 0 : 1);
