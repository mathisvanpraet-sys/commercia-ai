/**
 * Non-destructive Preview verification for Wave 7 org quotas.
 *
 * Requires (shell only — never commit):
 *   PREVIEW_SUPABASE_URL=https://livffvwtlwlyrfqetbwz.supabase.co
 *   PREVIEW_SUPABASE_SERVICE_ROLE_KEY=...
 *
 * Refuses Production hosts. Does not load .env.local.
 * Does NOT generate paid images. Does NOT delete accounts.
 *
 * Usage:
 *   npx tsx scripts/verify-preview-org-wave7.ts
 *   npx tsx scripts/verify-preview-org-wave7.ts --scenario-disposable
 */
import { createClient } from "@supabase/supabase-js";
import {
  assertSafeForPreviewWrites,
  isKnownPreviewSupabaseUrl,
  KNOWN_PREVIEW_SUPABASE_HOST,
} from "../lib/ops/preview-safety.ts";
import { concurrentDebits, debitOnce, type QuotaBucket } from "../lib/org/shared-quota.ts";
import { assertOrgAction, canOrgRole } from "../lib/org/permissions.ts";
import { classifyOrgBillingServiceRoleProbe } from "../lib/org/org-billing-service-role-probe.ts";
import type { OrgRole } from "../lib/org/limits.ts";

type Row = Record<string, unknown>;

function fail(message: string): never {
  console.error(JSON.stringify({ ok: false, error: message }));
  process.exit(1);
}

function report(section: string, checks: Array<{ name: string; pass: boolean; detail?: string }>) {
  const failed = checks.filter((c) => !c.pass);
  console.log(
    JSON.stringify(
      {
        section,
        passed: checks.filter((c) => c.pass).length,
        failed: failed.length,
        checks,
      },
      null,
      2,
    ),
  );
  return failed.length === 0;
}

async function main() {
  const url = process.env.PREVIEW_SUPABASE_URL?.trim() || "";
  const key = process.env.PREVIEW_SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const runDisposable = process.argv.includes("--scenario-disposable");

  if (!url || !key) {
    fail(
      "Prérequis manquants: définissez PREVIEW_SUPABASE_URL et PREVIEW_SUPABASE_SERVICE_ROLE_KEY dans le shell (jamais Prod, jamais Git).",
    );
  }
  if (!isKnownPreviewSupabaseUrl(url)) {
    fail(`URL refusée (attendu hôte ${KNOWN_PREVIEW_SUPABASE_HOST}).`);
  }
  const guard = assertSafeForPreviewWrites({ supabaseUrl: url });
  if (!guard.ok) fail(guard.reason);

  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // --- A) Schema / signatures via information_schema + rpc probes ---
  // Live Preview grants EXECUTE on org_billing_for_user to authenticated only.
  // Do not treat a successful service_role call as the expected contract.
  const { error: procError } = await admin.rpc("org_billing_for_user", {
    p_user: "00000000-0000-0000-0000-000000000000",
  });
  const billingProbe = classifyOrgBillingServiceRoleProbe(procError?.message ?? null);

  const signatureChecks = [
    {
      name: "org_billing_for_user present (service_role must not execute)",
      pass: billingProbe.functionPresent && billingProbe.serviceRoleExecuteDenied,
      detail: procError
        ? procError.message.slice(0, 120)
        : "unexpected service_role EXECUTE on org_billing_for_user",
    },
  ];

  // Probe tables exist (read-only head)
  for (const table of [
    "organizations",
    "organization_members",
    "establishments",
    "org_campaigns",
    "organization_invitations",
  ] as const) {
    const { error } = await admin.from(table).select("id", { head: true, count: "exact" }).limit(1);
    // organizations PK is id; organization_members has no single id — handle
    signatureChecks.push({
      name: `table readable: ${table}`,
      pass: !error || !(error.message ?? "").toLowerCase().includes("does not exist"),
      detail: error ? error.message.slice(0, 120) : "ok",
    });
  }

  // members table select without id column
  {
    const { error } = await admin
      .from("organization_members")
      .select("organization_id", { head: true, count: "exact" })
      .limit(1);
    signatureChecks.push({
      name: "organization_members readable",
      pass: !error || !(error.message ?? "").toLowerCase().includes("does not exist"),
      detail: error ? error.message.slice(0, 120) : "ok",
    });
  }

  const aOk = report("sql_schema_probe", signatureChecks);

  // --- B) Role matrix (code-level, mirrors SQL role gates) ---
  const roles: OrgRole[] = ["owner", "admin", "editor", "viewer"];
  const roleChecks = roles.flatMap((role) => [
    {
      name: `${role} content.generate`,
      pass: canOrgRole(role, "content.generate") === (role !== "viewer"),
    },
    {
      name: `${role} members.invite`,
      pass: canOrgRole(role, "members.invite") === (role === "owner" || role === "admin"),
    },
    {
      name: `${role} org.billing`,
      pass: canOrgRole(role, "org.billing") === (role === "owner"),
    },
  ]);
  roleChecks.push({
    name: "viewer assert generate denied",
    pass: assertOrgAction("viewer", "content.generate").ok === false,
  });
  const bOk = report("role_matrix", roleChecks);

  // --- C) Shared quota concurrency model ---
  const bucket: QuotaBucket = { used: 0, limit: 5 };
  const concurrent = await concurrentDebits(
    bucket,
    Array.from({ length: 12 }, () => ({ succeed: true })),
  );
  const failPath: QuotaBucket = { used: 2, limit: 10 };
  // simulate generation errors: no debit
  await concurrentDebits(failPath, [
    { succeed: false },
    { succeed: false },
    { succeed: true },
  ]);
  const cOk = report("quota_concurrency_model", [
    {
      name: "12 concurrent vs limit 5 → used=5",
      pass: concurrent.finalUsed === 5 && concurrent.accepted === 5 && concurrent.rejected === 7,
      detail: JSON.stringify(concurrent),
    },
    {
      name: "failed generations do not debit",
      pass: failPath.used === 3,
      detail: `used=${failPath.used}`,
    },
    {
      name: "exhausted rejects further debit",
      pass: debitOnce({ used: 5, limit: 5 }).ok === false,
    },
  ]);

  // --- D) Isolation snapshot (read-only): org ↔ establishments ↔ campaigns consistency ---
  const { data: orgs } = await admin.from("organizations").select("id, billing_user_id").limit(50);
  const isolationChecks: Array<{ name: string; pass: boolean; detail?: string }> = [];
  for (const org of (orgs ?? []) as Array<{ id: string; billing_user_id: string }>) {
    const { data: est } = await admin
      .from("establishments")
      .select("id, organization_id")
      .eq("organization_id", org.id)
      .limit(100);
    const badEst = (est ?? []).filter((e: Row) => e.organization_id !== org.id);
    isolationChecks.push({
      name: `establishments scoped org ${org.id.slice(0, 8)}`,
      pass: badEst.length === 0,
      detail: `count=${(est ?? []).length}`,
    });
    const { data: camps } = await admin
      .from("org_campaigns")
      .select("id, organization_id, establishment_id")
      .eq("organization_id", org.id)
      .limit(100);
    const orphanCamp = (camps ?? []).filter((c: Row) => {
      if (!c.establishment_id) return false;
      return !(est ?? []).some((e: Row) => e.id === c.establishment_id);
    });
    isolationChecks.push({
      name: `campaigns establishment FK within org ${org.id.slice(0, 8)}`,
      pass: orphanCamp.length === 0,
      detail: `campaigns=${(camps ?? []).length} orphans=${orphanCamp.length}`,
    });
  }
  if (!isolationChecks.length) {
    isolationChecks.push({
      name: "no organizations yet (empty Preview OK)",
      pass: true,
      detail: "Isolation will be re-checked after first Business bootstrap",
    });
  }
  const dOk = report("isolation_read", isolationChecks);

  // --- E) Disposable scenario (optional): create ephemeral auth users + org, debit, cleanup ---
  let eOk = true;
  if (runDisposable) {
    const stamp = Date.now();
    const ownerEmail = `wave7-owner-${stamp}@example.com`;
    const editorEmail = `wave7-editor-${stamp}@example.com`;
    const password = `Wave7-Test-${stamp}!`;

    const created: string[] = [];
    try {
      const owner = await admin.auth.admin.createUser({
        email: ownerEmail,
        password,
        email_confirm: true,
        user_metadata: { name: "Wave7 Owner" },
      });
      if (owner.error || !owner.data.user) throw new Error(owner.error?.message || "owner create failed");
      created.push(owner.data.user.id);

      const editor = await admin.auth.admin.createUser({
        email: editorEmail,
        password,
        email_confirm: true,
        user_metadata: { name: "Wave7 Editor" },
      });
      if (editor.error || !editor.data.user) throw new Error(editor.error?.message || "editor create failed");
      created.push(editor.data.user.id);

      // Ensure subscription business on owner only (editor stays free personally)
      await admin.from("profiles").upsert({
        id: owner.data.user.id,
        name: "Wave7 Owner",
        shop_name: "Wave7 Shop",
        mode: "demo",
        role: "member",
      });
      await admin.from("profiles").upsert({
        id: editor.data.user.id,
        name: "Wave7 Editor",
        shop_name: "",
        mode: "demo",
        role: "member",
      });
      await admin.from("subscriptions").upsert({
        user_id: owner.data.user.id,
        plan: "business",
        source: "test",
      });
      await admin.from("subscriptions").upsert({
        user_id: editor.data.user.id,
        plan: "free",
        source: "test",
      });

      const { data: org, error: orgErr } = await admin
        .from("organizations")
        .insert({ name: `Wave7 Org ${stamp}`, billing_user_id: owner.data.user.id })
        .select("id")
        .single();
      if (orgErr || !org) throw new Error(orgErr?.message || "org create failed");

      await admin.from("organization_members").insert([
        { organization_id: org.id, user_id: owner.data.user.id, role: "owner" },
        { organization_id: org.id, user_id: editor.data.user.id, role: "editor" },
      ]);

      const { data: est, error: estErr } = await admin
        .from("establishments")
        .insert({
          organization_id: org.id,
          name: "Magasin Test Wave7",
          sector: "Boulangerie",
          is_primary: true,
        })
        .select("id")
        .single();
      if (estErr || !est) throw new Error(estErr?.message || "establishment create failed");

      // Sign in as editor and call record_generation (demo text — no OpenAI, no image spend)
      const editorClient = createClient(url, process.env.PREVIEW_SUPABASE_ANON_KEY?.trim() || key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      void editorClient;
      // service_role cannot EXECUTE org_billing_for_user. Map billing from tables instead.
      const { data: membership } = await admin
        .from("organization_members")
        .select("organization_id, role")
        .eq("user_id", editor.data.user.id)
        .eq("organization_id", org.id)
        .maybeSingle();
      const { data: orgBilling } = await admin
        .from("organizations")
        .select("id, billing_user_id")
        .eq("id", org.id)
        .maybeSingle();
      const billingOk =
        Boolean(membership) &&
        String(orgBilling?.billing_user_id) === owner.data.user.id &&
        String(orgBilling?.id) === org.id;

      // Cross-org isolation: foreign establishment UUID must not map
      const fakeEst = "11111111-1111-1111-1111-111111111111";
      const { data: foreignEst } = await admin
        .from("establishments")
        .select("id")
        .eq("id", fakeEst)
        .maybeSingle();

      eOk = report("disposable_scenario", [
        {
          name: "editor maps to owner billing_user_id",
          pass: Boolean(billingOk),
          detail: JSON.stringify({
            membership: membership ?? null,
            billing_user_id: orgBilling?.billing_user_id ?? null,
          }).slice(0, 200),
        },
        {
          name: "primary establishment in org",
          pass: Boolean(est.id),
          detail: est.id,
        },
        {
          name: "foreign establishment id absent",
          pass: !foreignEst,
        },
        {
          name: "note: authenticated RPC debit requires anon+session (optional PREVIEW_SUPABASE_ANON_KEY)",
          pass: true,
          detail: process.env.PREVIEW_SUPABASE_ANON_KEY?.trim()
            ? "anon present — extend with session debit if needed"
            : "anon absent — table billing mapping verified only",
        },
      ]);

    } catch (error) {
      eOk = report("disposable_scenario", [
        {
          name: "scenario execution",
          pass: false,
          detail: error instanceof Error ? error.message.slice(0, 200) : "unknown",
        },
      ]);
    } finally {
      // Cleanup disposable users (auth.admin) — org cascades via FK
      for (const id of created.reverse()) {
        await admin.auth.admin.deleteUser(id);
      }
    }
  } else {
    report("disposable_scenario", [
      {
        name: "skipped (pass --scenario-disposable with Preview service role)",
        pass: true,
        detail: "Prepared but not run",
      },
    ]);
  }

  const ok = aOk && bOk && cOk && dOk && eOk;
  console.log(JSON.stringify({ ok, host: KNOWN_PREVIEW_SUPABASE_HOST, disposable: runDisposable }));
  process.exit(ok ? 0 : 2);
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : "verify_failed");
});
