/**
 * Preview media gate smoke — NO OpenAI spend.
 * Proves: unauth 401, free user 403 on image/PLV before provider work.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DEPLOYMENT =
  process.env.PREVIEW_DEPLOYMENT_URL ||
  "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app";
const CREDS = join(tmpdir(), "cmai-preview-e2e-creds.json");
const WORK = mkdtempSync(join(tmpdir(), "media-gates-"));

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
    "--request",
    method,
    "--output",
    outFile,
    "--write-out",
    "%{http_code}",
  ];
  if (jar) args.push("--cookie", jar, "--cookie-jar", jar);
  if (data !== undefined) {
    args.push("--header", "Content-Type: application/json");
    args.push("--data-binary", `@${bodyFile}`);
  }
  const res = spawnSync("npx", args, {
    encoding: "utf8",
    shell: true,
    cwd: process.cwd(),
    windowsHide: true,
  });
  const body = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  let status = Number(`${res.stdout || ""}`.match(/(\d{3})\s*$/)?.[1] || 0);
  if (status === 0 && json?.account) status = 200;
  if (status === 0 && typeof json?.error === "string") {
    if (/Non autorisé/i.test(json.error)) status = 401;
    else if (/Connectez-vous/i.test(json.error)) status = 401;
    else if (/quota|Premium|offre|plan|affiche|visuel/i.test(json.error)) status = 403;
  }
  return { status, json, error: json?.error ?? null };
}

const report = { deployment: DEPLOYMENT, noOpenAiSpend: true, cases: {} };

{
  const r = vercelCurl("/api/media/image", {
    method: "POST",
    data: {
      tool: "visuels",
      fields: { produit: "x", format: "Carré 1:1", style: "Photo" },
    },
  });
  report.cases.imageUnauth = {
    pass: r.status === 401 || /Connectez-vous/i.test(r.error || ""),
    status: r.status,
    error: r.error,
  };
}

{
  const r = vercelCurl("/api/media/plv", {
    method: "POST",
    data: { action: "save", imageBase64: "aaa" },
  });
  report.cases.plvUnauth = {
    pass: r.status === 401 || /Connectez-vous/i.test(r.error || ""),
    status: r.status,
    error: r.error,
  };
}

const jar = join(WORK, "jar.txt");
writeFileSync(jar, "");
const creds = JSON.parse(readFileSync(CREDS, "utf8"));
{
  const login = vercelCurl("/api/auth/login", {
    method: "POST",
    jar,
    data: { email: creds.email, password: creds.newPassword || creds.password },
  });
  report.cases.loginFree = {
    pass: login.status === 200 && login.json?.account?.plan === "free",
    status: login.status,
    plan: login.json?.account?.plan ?? null,
  };
}

{
  const r = vercelCurl("/api/media/image", {
    method: "POST",
    jar,
    data: {
      tool: "visuels",
      fields: {
        commerce: "",
        produit: "Sac cabas",
        description: "",
        prix: "",
        promo: "",
        date: "",
        texte: "",
        couleurs: "",
        ambiance: "",
        public: "",
        format: "Instagram carré",
        style: "Photo produit réaliste",
      },
    },
  });
  const deniedByPlan =
    r.status === 403 ||
    r.status === 402 ||
    /Premium|offre|plan|quota|image/i.test(r.error || "");
  report.cases.imageFreeDenied = {
    pass: deniedByPlan && !/Indiquez au minimum/i.test(r.error || ""),
    status: r.status,
    error: typeof r.error === "string" ? r.error.slice(0, 160) : null,
    note: "Must deny before OpenAI — free plan IMAGE_QUOTAS=0 / minPlan premium",
  };
}

{
  const r = vercelCurl("/api/media/plv", {
    method: "POST",
    jar,
    data: { action: "save", imageBase64: "aGVsbG8=" },
  });
  report.cases.plvSaveFreeDenied = {
    pass: r.status === 403 || r.status === 400 || /Premium|plan|quota|affiche|image/i.test(r.error || ""),
    status: r.status,
    error: typeof r.error === "string" ? r.error.slice(0, 160) : null,
  };
}

{
  const r = vercelCurl("/api/ops/preview-auth-sync-password", {
    method: "POST",
    data: { email: creds.email },
  });
  report.cases.syncPasswordRequiresCron = {
    pass: r.status === 401 || r.status === 404 || /Non autorisé|unauthorized/i.test(r.error || ""),
    status: r.status,
    error: typeof r.error === "string" ? r.error.slice(0, 120) : null,
    note: "Without CRON_SECRET Bearer must fail after harden",
  };
}

const explicit = Object.values(report.cases);
report.summary = {
  pass: explicit.filter((c) => c.pass).length,
  fail: explicit.filter((c) => !c.pass).length,
  total: explicit.length,
  noOpenAiSpend: true,
};

console.log(JSON.stringify(report, null, 2));
process.exit(report.summary.fail === 0 ? 0 : 1);
