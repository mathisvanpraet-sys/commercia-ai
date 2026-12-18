import { parseFeedbackInput } from "@/lib/feedback/validate";
import { accountContext } from "@/lib/server/account-source";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

function missingRpc(error: { code?: string; message?: string }) {
  return error.code === "PGRST202" || (error.message ?? "").toLowerCase().includes("could not find");
}

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`feedback:${ip}`, 8, 600)) {
    return NextResponse.json(
      { error: "Trop de retours envoyés. Réessayez dans quelques minutes." },
      { status: 429 },
    );
  }

  const context = await accountContext();
  if (context.kind !== "supabase") {
    return NextResponse.json({ error: "Connectez-vous pour envoyer un retour." }, { status: 401 });
  }

  const parsed = parseFeedbackInput(await request.json().catch(() => null));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { error } = await context.supabase.rpc("submit_tester_feedback", {
    p_kind: parsed.value.kind,
    p_body: parsed.value.body,
    p_page_path: parsed.value.pagePath,
  });
  if (!error) {
    return NextResponse.json({
      ok: true,
      notice: "Merci. Votre retour est enregistré et lié à votre compte. Aucun e-mail n'est envoyé.",
    });
  }

  console.error(error.code ?? "feedback_error");
  if (!missingRpc(error)) {
    return NextResponse.json({ error: "Le retour n'a pas pu être enregistré." }, { status: 503 });
  }

  // Preview fallback until add-tester-feedback-v1.sql is applied: reuse contact RPC,
  // without asking the tester for extra personal data.
  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  const name =
    "account" in loaded && loaded.account.name.trim().length >= 2
      ? loaded.account.name.trim().slice(0, 80)
      : "Testeur";
  const email = (context.authUser.email ?? "").trim();
  if (!email) {
    return NextResponse.json({ error: "Compte sans e-mail : retour impossible." }, { status: 400 });
  }
  const stamped = `[tester_feedback kind=${parsed.value.kind} user=${context.authUser.id} path=${parsed.value.pagePath ?? "/retours"}] ${parsed.value.body}`.slice(
    0,
    1000,
  );
  const fallback = await context.supabase.rpc("submit_contact_message", {
    p_name: name,
    p_email: email,
    p_message: stamped,
  });
  if (fallback.error) {
    console.error(fallback.error.code ?? "feedback_fallback_error");
    return NextResponse.json({ error: "Le retour n'a pas pu être enregistré." }, { status: 503 });
  }

  return NextResponse.json({
    ok: true,
    notice: "Merci. Votre retour est enregistré et lié à votre compte. Aucun e-mail n'est envoyé.",
  });
}
