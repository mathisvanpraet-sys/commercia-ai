import { acceptInvitation } from "@/lib/server/org";
import { accountContext } from "@/lib/server/account-source";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!token || token.length < 20) {
    return NextResponse.json({ error: "Jeton d'invitation manquant." }, { status: 400 });
  }

  const context = await accountContext();
  if (context.kind !== "supabase" || !context.authUser.email) {
    return NextResponse.json(
      { error: "Connectez-vous avec le compte e-mail invité pour accepter." },
      { status: 401 },
    );
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Service indisponible." }, { status: 503 });
  }

  const result = await acceptInvitation(admin, {
    rawToken: token,
    userId: context.authUser.id,
    userEmail: context.authUser.email,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true, organizationId: result.organizationId });
}
