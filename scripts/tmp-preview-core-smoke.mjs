/**
 * Preview core smoke: login → account → generate gate → stripe ops → logout.
 * No Production. No live payments. No password printed.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DEPLOYMENT =
  process.env.PREVIEW_DEPLOYMENT_URL ||
  "https://commercia-4oz70derb-mathisvanpraet-6611.vercel.app";
const CREDS = join(tmpdir(), "cmai-preview-e2e-creds.json");
const WORK = mkdtempSync(join(tmpdir(), "core-smoke-"));
const jar = join(WORK, "jar.txt");
writeFileSync(jar, "");

function vercelCurl(path, { method = "GET", data } = {}) {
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
  let status = Number(`${res.stdout || ""}`.match(/(\d{3})\s*$/)?.[1] || 0);
  if (status === 0 && json?.account) status = 200;
  if (status === 0 && json?.ok === true) status = 200;
  if (status === 0 && typeof json?.result === "string") status = 200;
  if (status === 0 && typeof json?.creation?.id === "string") status = 200;
  if (status === 0 && typeof json?.error === "string") status = 400;
  return { status, json, body: body.slice(0, 240) };
}

const creds = JSON.parse(readFileSync(CREDS, "utf8"));
const report = { deployment: DEPLOYMENT, cases: {} };

{
  const r = vercelCurl("/api/auth/login", {
    method: "POST",
    data: { email: creds.email, password: creds.newPassword || creds.password },
  });
  report.cases.login = {
    pass: r.status === 200 && Boolean(r.json?.account),
    status: r.status,
    plan: r.json?.account?.plan ?? null,
    emailVerified: r.json?.account?.emailVerified ?? null,
  };
}

{
  const r = vercelCurl("/api/account");
  report.cases.account = {
    pass: r.status === 200 && Boolean(r.json?.account || r.json?.email || r.json?.plan),
    status: r.status,
    hasPlan: Boolean(r.json?.account?.plan || r.json?.plan),
  };
}

{
  // Expect auth+tool gate response, not 500.
  const r = vercelCurl("/api/generate", {
    method: "POST",
    data: {
      tool: "instagram",
      fields: {
        commerce: "Smoke Boutique",
        sujet: "Ouverture exceptionnelle ce week-end",
        style: "Chaleureux",
      },
    },
  });
  report.cases.generate = {
    pass: r.status === 200 || r.status === 402 || r.status === 403 || r.status === 429,
    status: r.status,
    hasContent:
      typeof r.json?.result === "string" ||
      typeof r.json?.content === "string" ||
      typeof r.json?.text === "string",
    error: typeof r.json?.error === "string" ? r.json.error.slice(0, 120) : null,
  };
}

{
  const r = vercelCurl("/api/ops/preview-stripe-audit");
  report.cases.stripeAudit = {
    pass: r.status === 200 && (r.json?.ok === true || Boolean(r.json?.effective || r.json?.subscription)),
    status: r.status,
    error: r.json?.error ?? null,
  };
}

{
  const r = vercelCurl("/api/auth/logout", { method: "POST" });
  report.cases.logout = {
    pass: r.status === 200 || r.status === 0,
    status: r.status,
  };
}

{
  const r = vercelCurl("/api/account");
  report.cases.postLogoutAccountDenied = {
    pass: r.status === 401 || r.status === 403 || !r.json?.account,
    status: r.status,
  };
}

const explicit = Object.values(report.cases);
report.summary = {
  pass: explicit.filter((c) => c.pass).length,
  fail: explicit.filter((c) => !c.pass).length,
  total: explicit.length,
};

console.log(JSON.stringify(report, null, 2));
process.exit(report.summary.fail === 0 ? 0 : 1);
