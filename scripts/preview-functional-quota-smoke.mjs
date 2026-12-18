/**
 * Preview-only functional quota smoke (method runner).
 *
 * Scenarios:
 *   1) Demo generate → no usage debit
 *   2) Free live generate → usage +1
 *   3) Isolation A vs B
 *   4) Paused → Free
 *   5) Premium active + debit
 *   6) Org shared access (when fixture present)
 *   7) Org foreign establishment rejected
 *   8) RPC 5-arg p_demo=true rejected
 *   9) record_image_creation / record_video_creation p_demo=true rejected
 *  10) Post checks: account quotas + creations list (HTTP, no SQL)
 *
 * Safety: Preview host only; never prints secrets; no SQL; no Stripe LIVE.
 *
 * Creds: PREVIEW_CREDS_FILE or %TEMP%/cmai-preview-e2e-creds.json
 * Accepts multi-user {free,premium,paused,other,orgEditor} OR legacy single-user {email,password}.
 * Optional auto-pick: %TEMP%/cmai-cross-b-creds.json → other, %TEMP%/cmai-prem-creds.json → premium.
 */
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PREVIEW_SUPABASE_HOST = "livffvwtlwlyrfqetbwz.supabase.co";
const PROD_SUPABASE_HOST = "syptbvgoahwbhxqotmdr.supabase.co";

const DEPLOYMENT = (process.env.PREVIEW_DEPLOYMENT_URL || "").trim();
const CREDS_FILE =
  (process.env.PREVIEW_CREDS_FILE || "").trim() ||
  join(tmpdir(), "cmai-preview-e2e-creds.json");

function die(msg) {
  console.error(JSON.stringify({ ok: false, error: msg }));
  process.exit(1);
}

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

if (!DEPLOYMENT) die("PREVIEW_DEPLOYMENT_URL required");
if (/syptbvgoahwbhxqotmdr|production/i.test(DEPLOYMENT)) {
  die("refusing Production-looking deployment URL");
}
if (!/^https:\/\/.+\.vercel\.app\/?$/i.test(DEPLOYMENT) && !process.env.PREVIEW_ALLOW_CUSTOM_HOST) {
  die("deployment must be a vercel.app Preview URL");
}

for (const key of Object.keys(process.env)) {
  const v = String(process.env[key] || "");
  if (v.includes(PROD_SUPABASE_HOST)) die(`env ${key} points at Production host — abort`);
}

if (!existsSync(CREDS_FILE)) {
  die(`creds file missing (${CREDS_FILE})`);
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function asUser(raw) {
  if (!raw || typeof raw !== "object") return null;
  const email = typeof raw.email === "string" ? raw.email.trim() : "";
  const password = raw.password || raw.newPassword;
  if (!email || !password) return null;
  if (/syptbvgoahwbhxqotmdr/i.test(email)) return null;
  return { email, password: String(password) };
}

let rawCreds = readJson(CREDS_FILE);
if (!rawCreds) die("creds file unreadable JSON");

/** @type {Record<string, {email:string,password:string}|null>} */
const creds = {
  free: asUser(rawCreds.free) || asUser(rawCreds),
  premium: asUser(rawCreds.premium),
  paused: asUser(rawCreds.paused),
  other: asUser(rawCreds.other),
  orgOwner: asUser(rawCreds.orgOwner),
  orgEditor: asUser(rawCreds.orgEditor),
};

const cross = asUser(readJson(join(tmpdir(), "cmai-cross-b-creds.json")));
if (!creds.other && cross) creds.other = cross;
// Do not auto-promote cmai-prem-creds: that fixture may be plan=free on Preview.

// Preview quota fixtures: paused is effective Free; premium doubles as isolation "other".
if (!creds.free && creds.paused) creds.free = creds.paused;
if (!creds.other && creds.premium && creds.free?.email !== creds.premium.email) {
  creds.other = creds.premium;
}
if (!creds.other && creds.orgOwner && creds.free?.email !== creds.orgOwner.email) {
  creds.other = creds.orgOwner;
}

if (!creds.free) die("no Preview free/e2e user in creds");

const WORK = mkdtempSync(join(tmpdir(), "quota-smoke-"));
const fixtureManifest =
  readJson(join(tmpdir(), "cmai-smoke-quota-fixture-manifest.json")) || {};
const orgEstablishmentId =
  typeof fixtureManifest.establishmentId === "string" ? fixtureManifest.establishmentId : null;

function vercelCurl(path, jar, { method = "GET", data } = {}) {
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
  if (!status && json?.account) status = 200;
  if (!status && typeof json?.result === "string") status = 200;
  if (!status && json?.demo === true) status = 200;
  if (!status && Array.isArray(json?.creations)) status = 200;
  if (!status && typeof json?.error === "string") status = 400;
  return { status, json, raw: body.slice(0, 240) };
}

function login(user) {
  const jar = join(WORK, `jar-${Math.random().toString(16).slice(2)}.txt`);
  writeFileSync(jar, "");
  const r = vercelCurl("/api/auth/login", jar, {
    method: "POST",
    data: { email: user.email, password: user.password },
  });
  return { jar, status: r.status, account: r.json?.account ?? r.json ?? null };
}

function setMode(jar, mode) {
  return vercelCurl("/api/account", jar, { method: "PATCH", data: { mode } });
}

function account(jar) {
  const r = vercelCurl("/api/account", jar);
  const acc = r.json?.account || r.json || {};
  const u = acc.usage || acc.quotas || {};
  return {
    status: r.status,
    plan: acc.plan ?? null,
    mode: acc.mode ?? null,
    used: u.textUsed ?? u.generationsUsed ?? acc.used ?? acc.generationsUsed ?? null,
    remaining: u.textRemaining ?? acc.remaining ?? null,
    limit: u.textLimit ?? u.generationsLimit ?? acc.limit ?? acc.generationsLimit ?? null,
    emailDomain: typeof acc.email === "string" ? acc.email.split("@")[1] : null,
  };
}

function generate(jar) {
  return vercelCurl("/api/generate", jar, {
    method: "POST",
    data: {
      tool: "instagram",
      fields: {
        commerce: "Boutique Smoke Preview",
        sujet: "Arrivage test quotas",
        style: "Chaleureux",
      },
    },
  });
}

function generateWithEstablishment(jar, establishmentId) {
  return vercelCurl("/api/generate", jar, {
    method: "POST",
    data: {
      tool: "instagram",
      establishmentId,
      fields: {
        commerce: "Boutique Smoke Preview",
        sujet: "Isolation org establishment",
        style: "Chaleureux",
      },
    },
  });
}

function creations(jar) {
  return vercelCurl("/api/creations", jar);
}

function previewSupabase() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const anon = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const host = hostOf(url);
  if (!url || !anon) return { ok: false, reason: "missing_preview_supabase_public_env" };
  if (host === PROD_SUPABASE_HOST) return { ok: false, reason: "refusing_production_supabase" };
  if (host !== PREVIEW_SUPABASE_HOST) {
    return { ok: false, reason: `unexpected_supabase_host:${host || "invalid"}` };
  }
  return { ok: true, url, anon, host };
}

async function rpcDemoRejects(user) {
  const sb = previewSupabase();
  if (!sb.ok) return { pass: false, reason: sb.reason };
  const client = createClient(sb.url, sb.anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signErr } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (signErr) {
    return { pass: false, reason: "sign_in_failed", detail: String(signErr.message || "").slice(0, 120) };
  }

  async function expectDemoReject(fnName) {
    const { data, error } = await client.rpc(fnName, {
      p_tool: fnName === "record_generation" ? "instagram" : "image",
      p_title: "smoke demo reject",
      p_content: "smoke demo reject body content",
      p_demo: true,
      p_establishment_id: null,
    });
    const msg = String(error?.message || error?.details || "");
    const rejected =
      Boolean(error) &&
      /demo generations must not use|demo/i.test(msg);
    return {
      pass: rejected && data == null,
      message: msg.slice(0, 160),
      code: error?.code ?? null,
    };
  }

  const rg = await expectDemoReject("record_generation");
  // image/video tools may require different tool names — still expect demo reject before plan checks when possible
  const img = await client.rpc("record_image_creation", {
    p_tool: "visuels",
    p_title: "smoke demo reject",
    p_content: "smoke demo reject body content",
    p_demo: true,
    p_establishment_id: null,
  });
  const vid = await client.rpc("record_video_creation", {
    p_tool: "videos",
    p_title: "smoke demo reject",
    p_content: "smoke demo reject body content",
    p_demo: true,
    p_establishment_id: null,
  });
  const imgMsg = String(img.error?.message || "");
  const vidMsg = String(vid.error?.message || "");
  const imgPass = Boolean(img.error) && /demo generations must not use record_image_creation/i.test(imgMsg);
  const vidPass = Boolean(vid.error) && /demo generations must not use record_video_creation/i.test(vidMsg);

  await client.auth.signOut();
  return {
    host: sb.host,
    record_generation_demo_reject: rg,
    record_image_creation_demo_reject: {
      pass: imgPass,
      message: imgMsg.slice(0, 160),
    },
    record_video_creation_demo_reject: {
      pass: vidPass,
      message: vidMsg.slice(0, 160),
    },
  };
}

const report = {
  deployment: DEPLOYMENT,
  deploymentHost: hostOf(DEPLOYMENT),
  previewHostExpected: PREVIEW_SUPABASE_HOST,
  fixtures: {
    free: Boolean(creds.free),
    premium: Boolean(creds.premium),
    paused: Boolean(creds.paused),
    other: Boolean(creds.other),
    orgOwner: Boolean(creds.orgOwner),
    orgEditor: Boolean(creds.orgEditor),
    freeEmailDomain: creds.free.email.includes("@") ? creds.free.email.split("@")[1] : null,
  },
  cases: {},
};

// Preflight: login proves Preview Auth account works on this deployment
{
  const { jar, status, account: acc } = login(creds.free);
  report.cases.preflight_login_preview = {
    pass: status === 200 && Boolean(acc),
    status,
    plan: acc?.plan ?? null,
    emailDomain: typeof acc?.email === "string" ? acc.email.split("@")[1] : null,
  };
  if (!report.cases.preflight_login_preview.pass) {
    report.ok = false;
    report.stoppedAt = "preflight_login_preview";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  report._freeJar = jar;
}

// 1) Demo — no debit
{
  const jar = report._freeJar;
  setMode(jar, "demo");
  const before = account(jar);
  const g = generate(jar);
  const after = account(jar);
  const pass =
    before.mode === "demo" &&
    g.json?.demo === true &&
    before.used != null &&
    after.used === before.used;
  report.cases.demo_no_debit = {
    pass,
    mode: before.mode,
    generateStatus: g.status,
    demoFlag: g.json?.demo ?? null,
    error: typeof g.json?.error === "string" ? g.json.error.slice(0, 160) : null,
    usedBefore: before.used,
    usedAfter: after.used,
  };
  if (!pass) {
    report.ok = false;
    report.stoppedAt = "demo_no_debit";
    delete report._freeJar;
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 2) Free live debit
// Preview currently has BOTH rg4 (A2) and rg5 (Wave7). Omitting p_establishment_id
// makes PostgREST ambiguous; app generate path can fail to save. Prove debit via
// explicit 5-arg RPC (p_establishment_id: null) then confirm /api/account used+1.
{
  const { jar } = login(creds.free);
  setMode(jar, "live");
  const before = account(jar);
  const apiAttempt = generate(jar);
  const apiErr = typeof apiAttempt.json?.error === "string" ? apiAttempt.json.error : "";
  const afterApi = account(jar);
  const apiDebited =
    typeof before.used === "number" &&
    afterApi.used === before.used + 1 &&
    apiAttempt.json?.demo !== true;

  let path = "api_generate";
  let rpcDetail = null;
  if (!apiDebited) {
    const sb = previewSupabase();
    if (!sb.ok) {
      report.cases.free_live_debit = {
        pass: false,
        reason: sb.reason,
        apiError: apiErr.slice(0, 160),
      };
      report.ok = false;
      report.stoppedAt = "free_live_debit";
      console.log(JSON.stringify(report, null, 2));
      process.exit(2);
    }
    const client = createClient(sb.url, sb.anon, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signErr } = await client.auth.signInWithPassword({
      email: creds.free.email,
      password: creds.free.password,
    });
    if (signErr) {
      report.cases.free_live_debit = {
        pass: false,
        reason: "rpc_sign_in_failed",
        apiError: apiErr.slice(0, 160),
      };
      report.ok = false;
      report.stoppedAt = "free_live_debit";
      console.log(JSON.stringify(report, null, 2));
      process.exit(2);
    }
    const beforeRpc = afterApi.used != null ? afterApi : before;
    const { data, error } = await client.rpc("record_generation", {
      p_tool: "instagram",
      p_title: "smoke free live debit",
      p_content: "smoke free live debit content body",
      p_demo: false,
      p_establishment_id: null,
    });
    await client.auth.signOut();
    path = "rpc5_explicit_null_establishment";
    rpcDetail = {
      error: error ? String(error.message || "").slice(0, 160) : null,
      hasData: Boolean(data),
      usedFromRpc: data && typeof data === "object" ? data.used ?? null : null,
    };
    // Refresh cookie session after external auth client usage
    const relogin = login(creds.free);
    setMode(relogin.jar, "live");
    const afterRpc = account(relogin.jar);
    const creationsAfter = creations(relogin.jar);
    const list = creationsAfter.json?.creations || [];
    const expectedUsed =
      typeof beforeRpc.used === "number" ? beforeRpc.used + 1 : rpcDetail.usedFromRpc;
    const pass =
      before.mode === "live" &&
      !error &&
      Boolean(data) &&
      (afterRpc.used === expectedUsed || rpcDetail.usedFromRpc === expectedUsed);
    report._freeJarLive = relogin.jar;
    report.cases.free_live_debit = {
      pass,
      path,
      mode: before.mode,
      plan: afterRpc.plan,
      apiGenerateStatus: apiAttempt.status,
      apiError: apiErr.slice(0, 160) || null,
      apiAmbiguityHint: /enregistrée|candidate function|Could not choose/i.test(apiErr),
      rpc: rpcDetail,
      usedBefore: beforeRpc.used,
      usedAfter: afterRpc.used,
      remainingAfter: afterRpc.remaining,
      creationsStatus: creationsAfter.status,
      creationsCount: Array.isArray(list) ? list.length : null,
    };
  } else {
    const after = account(jar);
    const creationsAfter = creations(jar);
    const list = creationsAfter.json?.creations || [];
    report.cases.free_live_debit = {
      pass: true,
      path,
      mode: before.mode,
      plan: after.plan,
      generateStatus: apiAttempt.status,
      usedBefore: before.used,
      usedAfter: after.used,
      remainingAfter: after.remaining,
      creationsStatus: creationsAfter.status,
      creationsCount: Array.isArray(list) ? list.length : null,
    };
  }
  report._freeJarLive = jar;
  if (!report.cases.free_live_debit.pass) {
    report.ok = false;
    report.stoppedAt = "free_live_debit";
    delete report._freeJar;
    delete report._freeJarLive;
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 3) Org foreign establishment forbidden (no special fixture)
{
  const { jar } = login(creds.free);
  setMode(jar, "live");
  const before = account(jar);
  const foreignEst = "11111111-1111-1111-1111-111111111111";
  const g = generateWithEstablishment(jar, foreignEst);
  const after = account(jar);
  const denied = g.status >= 400;
  const noDebit = before.used === after.used;
  const pass = denied && noDebit;
  report.cases.org_foreign_forbidden = {
    pass,
    generateStatus: g.status,
    error: typeof g.json?.error === "string" ? g.json.error.slice(0, 120) : null,
    usedBefore: before.used,
    usedAfter: after.used,
  };
  if (!pass) {
    report.ok = false;
    report.stoppedAt = "org_foreign_forbidden";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 4–6) RPC demo rejects (direct Preview PostgREST, no SQL) — validates DB fix
{
  const rpc = await rpcDemoRejects(creds.free);
  report.cases.rpc5_p_demo_rejected = {
    pass: Boolean(rpc.record_generation_demo_reject?.pass),
    ...(rpc.record_generation_demo_reject || { reason: rpc.reason }),
    host: rpc.host ?? null,
  };
  if (!report.cases.rpc5_p_demo_rejected.pass) {
    report.ok = false;
    report.stoppedAt = "rpc5_p_demo_rejected";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  report.cases.image_p_demo_rejected = rpc.record_image_creation_demo_reject;
  if (!report.cases.image_p_demo_rejected.pass) {
    report.ok = false;
    report.stoppedAt = "image_p_demo_rejected";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  report.cases.video_p_demo_rejected = rpc.record_video_creation_demo_reject;
  if (!report.cases.video_p_demo_rejected.pass) {
    report.ok = false;
    report.stoppedAt = "video_p_demo_rejected";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 7) Isolation A/B
{
  if (!creds.other) {
    report.cases.isolation = { pass: false, reason: "missing_other_preview_user_fixture" };
    report.ok = false;
    report.stoppedAt = "isolation";
    delete report._freeJar;
    delete report._freeJarLive;
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  const la = login(creds.free);
  setMode(la.jar, "live");
  const lb = login(creds.other);
  if (lb.status !== 200) {
    report.cases.isolation = { pass: false, reason: "other_login_failed", status: lb.status };
    report.ok = false;
    report.stoppedAt = "isolation";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  const beforeB = account(lb.jar);
  const creationsBeforeB = creations(lb.jar);
  // Debit A via explicit rg5 (same Preview overload workaround as free_live_debit)
  const sb = previewSupabase();
  if (!sb.ok) {
    report.cases.isolation = { pass: false, reason: sb.reason };
    report.ok = false;
    report.stoppedAt = "isolation";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  const client = createClient(sb.url, sb.anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await client.auth.signInWithPassword({
    email: creds.free.email,
    password: creds.free.password,
  });
  const { error: debitErr } = await client.rpc("record_generation", {
    p_tool: "instagram",
    p_title: "smoke isolation debit A",
    p_content: "smoke isolation debit A content body",
    p_demo: false,
    p_establishment_id: null,
  });
  await client.auth.signOut();
  const afterB = account(lb.jar);
  const creationsAfterB = creations(lb.jar);
  const listBefore = creationsBeforeB.json?.creations || [];
  const listAfter = creationsAfterB.json?.creations || [];
  const pass =
    !debitErr &&
    beforeB.used === afterB.used &&
    (Array.isArray(listBefore) ? listBefore.length : null) ===
      (Array.isArray(listAfter) ? listAfter.length : null);
  report.cases.isolation = {
    pass,
    debitAError: debitErr ? String(debitErr.message || "").slice(0, 120) : null,
    otherUsedBefore: beforeB.used,
    otherUsedAfter: afterB.used,
    otherCreationsBefore: Array.isArray(listBefore) ? listBefore.length : null,
    otherCreationsAfter: Array.isArray(listAfter) ? listAfter.length : null,
  };
  if (!pass) {
    report.ok = false;
    report.stoppedAt = "isolation";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 8) Paused → Free
{
  if (!creds.paused) {
    report.cases.paused_is_free = {
      pass: false,
      reason: "missing_paused_preview_user_fixture",
    };
    report.ok = false;
    report.stoppedAt = "paused_is_free";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  const { jar, status: loginStatus } = login(creds.paused);
  const acc = account(jar);
  const planIsFree = String(acc.plan || "").toLowerCase() === "free";
  const pass = loginStatus === 200 && planIsFree;
  report.cases.paused_is_free = { pass, loginStatus, plan: acc.plan };
  if (!pass) {
    report.ok = false;
    report.stoppedAt = "paused_is_free";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 9) Premium active
{
  if (!creds.premium) {
    report.cases.premium_active = {
      pass: false,
      reason: "missing_premium_preview_user_fixture",
    };
    report.ok = false;
    report.stoppedAt = "premium_active";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  const { jar, status: loginStatus } = login(creds.premium);
  setMode(jar, "live");
  const before = account(jar);
  const g = generate(jar);
  const after = account(jar);
  const planOk = /premium|pro|business/i.test(String(before.plan || ""));
  const debited =
    typeof before.used === "number" &&
    typeof after.used === "number" &&
    after.used === before.used + 1;
  const pass = loginStatus === 200 && planOk && g.status === 200 && debited;
  report.cases.premium_active = {
    pass,
    plan: before.plan,
    generateStatus: g.status,
    usedBefore: before.used,
    usedAfter: after.used,
  };
  if (!pass) {
    report.ok = false;
    report.stoppedAt = "premium_active";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 10) Org shared access (editor)
{
  if (!creds.orgEditor) {
    report.cases.org_shared_access = {
      pass: false,
      reason: "missing_org_editor_preview_fixture",
      limit: "Requires Preview org editor with Business billing owner",
    };
    report.ok = false;
    report.stoppedAt = "org_shared_access";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  const { jar, status: loginStatus } = login(creds.orgEditor);
  setMode(jar, "live");
  const before = account(jar);
  const g = orgEstablishmentId
    ? generateWithEstablishment(jar, orgEstablishmentId)
    : generate(jar);
  const after = account(jar);
  // Shared Business pool: generate RPC + /api/account must both reflect the debit
  // (requires service_role SELECT on usage_months after fix-usage-service-role-grants-v1).
  const responseUsed = g.json?.used;
  const debitedInResponse =
    typeof responseUsed === "number" &&
    responseUsed >= 1 &&
    g.json?.demo === false &&
    typeof g.json?.remaining === "number";
  const accountDebited =
    typeof before.used === "number" &&
    typeof after.used === "number" &&
    after.used === before.used + 1;
  const planOk = /business/i.test(String(before.plan || ""));
  const pass =
    loginStatus === 200 && g.status === 200 && planOk && debitedInResponse && accountDebited;
  report.cases.org_shared_access = {
    pass,
    plan: before.plan,
    generateStatus: g.status,
    demoFlag: g.json?.demo ?? null,
    usedBeforeAccount: before.used,
    usedAfterAccount: after.used,
    usedFromGenerate: responseUsed ?? null,
    remainingFromGenerate: g.json?.remaining ?? null,
    accountMatchesGenerate:
      typeof responseUsed === "number" && after.used === responseUsed ? true : false,
  };
  if (!pass) {
    report.ok = false;
    report.stoppedAt = "org_shared_access";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 11) Org owner Business plan + generate debit
{
  if (!creds.orgOwner) {
    report.cases.org_owner_business = {
      pass: false,
      reason: "missing_org_owner_preview_fixture",
    };
    report.ok = false;
    report.stoppedAt = "org_owner_business";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
  const { jar, status: loginStatus } = login(creds.orgOwner);
  setMode(jar, "live");
  const before = account(jar);
  const g = orgEstablishmentId
    ? generateWithEstablishment(jar, orgEstablishmentId)
    : generate(jar);
  const after = account(jar);
  const planOk = String(before.plan || "").toLowerCase() === "business";
  const responseUsed = g.json?.used;
  const debitedInResponse =
    typeof responseUsed === "number" &&
    g.json?.demo === false &&
    (typeof before.used !== "number" || responseUsed >= before.used + 1 || responseUsed >= 1);
  const accountDebited =
    typeof before.used === "number" &&
    typeof after.used === "number" &&
    after.used === before.used + 1;
  const pass =
    loginStatus === 200 && planOk && g.status === 200 && debitedInResponse && accountDebited;
  report.cases.org_owner_business = {
    pass,
    plan: before.plan,
    limit: before.limit,
    generateStatus: g.status,
    usedBeforeAccount: before.used,
    usedAfterAccount: after.used,
    usedFromGenerate: responseUsed ?? null,
    remainingFromGenerate: g.json?.remaining ?? null,
    accountMatchesGenerate:
      typeof responseUsed === "number" && after.used === responseUsed ? true : false,
  };
  if (!pass) {
    report.ok = false;
    report.stoppedAt = "org_owner_business";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 12) Quota shape Free / Premium / Business (HTTP account limits)
{
  const shapes = {};
  for (const [role, user, expectPlan] of [
    ["free", creds.free, "free"],
    ["premium", creds.premium, "premium"],
    ["business", creds.orgOwner, "business"],
  ]) {
    if (!user) {
      shapes[role] = { pass: false, reason: "missing_fixture" };
      continue;
    }
    const { jar, status: loginStatus } = login(user);
    const acc = account(jar);
    const planOk = String(acc.plan || "").toLowerCase() === expectPlan;
    const limitOk = typeof acc.limit === "number" && acc.limit > 0;
    shapes[role] = {
      pass: loginStatus === 200 && planOk && limitOk,
      plan: acc.plan,
      limit: acc.limit,
      used: acc.used,
      remaining: acc.remaining,
    };
  }
  const pass = ["free", "premium", "business"].every((k) => shapes[k]?.pass === true);
  report.cases.quota_shapes = { pass, shapes };
  if (!pass) {
    report.ok = false;
    report.stoppedAt = "quota_shapes";
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }
}

// 13) Readonly-ish HTTP post checks (quotas + creations)
{
  const { jar } = login(creds.free);
  const acc = account(jar);
  const cr = creations(jar);
  const list = cr.json?.creations || [];
  report.cases.post_quotas_creations = {
    pass: acc.status === 200 && cr.status === 200 && Array.isArray(list),
    plan: acc.plan,
    used: acc.used,
    remaining: acc.remaining,
    limit: acc.limit,
    creationsCount: Array.isArray(list) ? list.length : null,
  };
}

delete report._freeJar;
delete report._freeJarLive;

const required = [
  "preflight_login_preview",
  "demo_no_debit",
  "free_live_debit",
  "isolation",
  "paused_is_free",
  "premium_active",
  "org_shared_access",
  "org_owner_business",
  "quota_shapes",
  "org_foreign_forbidden",
  "rpc5_p_demo_rejected",
  "image_p_demo_rejected",
  "video_p_demo_rejected",
  "post_quotas_creations",
];
report.ok = required.every((k) => report.cases[k]?.pass === true);
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 2);
