import { hashInvitationToken, normalizeInviteEmail } from "@/lib/org/invite-token";
import { accountContext } from "@/lib/server/account-source";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * Invitee refuses an invitation — revokes the pending invite without joining.
 * Does not create an organization.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!token || token.length < 20) {
    return NextResponse.json({ error: "Jeton d'invitation manquant." }, { status: 400 });
  }

  const context = await accountContext();
  if (context.kind !== "supabase" || !context.authUser.email) {
    return NextResponse.json(
      { error: "Connectez-vous avec le compte e-mail invité pour refuser." },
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

  const tokenHash = hashInvitationToken(token);
  const email = normalizeInviteEmail(context.authUser.email);
  const { data: invite } = await admin
    .from("organization_invitations")
    .select("id, email, accepted_at, revoked_at, expires_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!invite) {
    return NextResponse.json({ error: "Invitation introuvable." }, { status: 404 });
  }
  if (normalizeInviteEmail(invite.email) !== email) {
    return NextResponse.json(
      { error: "Cette invitation est destinée à une autre adresse e-mail." },
      { status: 403 },
    );
  }
  if (invite.accepted_at) {
    return NextResponse.json({ error: "Cette invitation a déjà été acceptée." }, { status: 409 });
  }
  if (invite.revoked_at) {
    return NextResponse.json({ ok: true, alreadyRevoked: true });
  }
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    return NextResponse.json({ error: "Cette invitation a expiré." }, { status: 410 });
  }

  const { error } = await admin
    .from("organization_invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", invite.id)
    .is("accepted_at", null)
    .is("revoked_at", null);

  if (error) {
    return NextResponse.json({ error: "Impossible de refuser l'invitation." }, { status: 400 });
  }

  return NextResponse.json({ ok: true, refused: true });
}
