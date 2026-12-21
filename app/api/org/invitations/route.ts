import type { OrgRole } from "@/lib/org/limits";
import { createInvitation } from "@/lib/server/org";
import { mailConfig, organizationInviteEmail, sendMail } from "@/lib/server/mail";
import { withBusinessOrg } from "@/lib/server/org-route";
import { appOrigin } from "@/lib/site";
import { NextResponse } from "next/server";

const ROLE_LABEL: Record<string, string> = {
  admin: "Administrateur",
  editor: "Éditeur",
  viewer: "Lecteur",
};

export async function GET() {
  const ctx = await withBusinessOrg("members.read");
  if ("error" in ctx) return ctx.error;

  const { data, error } = await ctx.admin
    .from("organization_invitations")
    .select("id, organization_id, email, role, expires_at, invited_by, created_at, accepted_at, revoked_at")
    .eq("organization_id", ctx.membership.organizationId)
    .order("created_at", { ascending: false });
  if (error) {
    return NextResponse.json({ error: "Impossible de charger les invitations." }, { status: 500 });
  }

  // Never return token_hash or raw tokens on list.
  return NextResponse.json({
    invitations: (data ?? []).map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      email: row.email,
      role: row.role,
      expiresAt: row.expires_at,
      invitedBy: row.invited_by,
      createdAt: row.created_at,
      acceptedAt: row.accepted_at,
      revokedAt: row.revoked_at,
      status: row.revoked_at
        ? "revoked"
        : row.accepted_at
          ? "accepted"
          : new Date(row.expires_at).getTime() <= Date.now()
            ? "expired"
            : "pending",
    })),
  });
}

export async function POST(request: Request) {
  const ctx = await withBusinessOrg("members.invite");
  if ("error" in ctx) return ctx.error;

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  const role = body?.role;
  if (role !== "admin" && role !== "editor" && role !== "viewer") {
    return NextResponse.json({ error: "Rôle d'invitation invalide." }, { status: 400 });
  }
  if (role === "owner") {
    return NextResponse.json({ error: "Le rôle Owner ne peut pas être invité." }, { status: 400 });
  }

  // Owner-only: promoting to admin is allowed for admins inviting editors/viewers;
  // only owner can invite admin — keep simple: admin+ can invite editor/viewer; owner invites admin.
  if (role === "admin" && ctx.membership.role !== "owner") {
    return NextResponse.json(
      { error: "Seul le propriétaire peut inviter un administrateur." },
      { status: 403 },
    );
  }

  const created = await createInvitation(ctx.admin, {
    organizationId: ctx.membership.organizationId,
    email,
    role: role as Exclude<OrgRole, "owner">,
    invitedBy: ctx.authUser.id,
  });
  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }

  const origin = appOrigin(request);
  const acceptUrl = `${origin}/parametres/equipe?invite=${encodeURIComponent(created.invitation.acceptToken!)}`;

  let emailSent = false;
  if (mailConfig()) {
    const mailed = await sendMail({
      to: created.invitation.email,
      subject: `Invitation Commercia AI — ${ctx.membership.orgName}`,
      html: organizationInviteEmail({
        organizationName: ctx.membership.orgName,
        roleLabel: ROLE_LABEL[created.invitation.role] ?? created.invitation.role,
        acceptUrl,
        expiresAt: created.invitation.expiresAt,
      }),
    });
    emailSent = mailed.ok;
  }

  // Token only returned once to the inviter UI — never logged.
  return NextResponse.json({
    invitation: {
      id: created.invitation.id,
      email: created.invitation.email,
      role: created.invitation.role,
      expiresAt: created.invitation.expiresAt,
      acceptUrl,
      emailSent,
    },
    notice: emailSent
      ? "Invitation envoyée par e-mail. Conservez aussi le lien ci-dessous (affiché une seule fois)."
      : "Copiez le lien d'invitation et envoyez-le au collaborateur. Le jeton n'est affiché qu'une seule fois.",
  });
}

export async function PATCH(request: Request) {
  const ctx = await withBusinessOrg("members.manage");
  if ("error" in ctx) return ctx.error;
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const action = body?.action;
  if (!id) return NextResponse.json({ error: "Invitation introuvable." }, { status: 400 });

  if (action === "revoke") {
    const { error } = await ctx.admin
      .from("organization_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id)
      .eq("organization_id", ctx.membership.organizationId)
      .is("accepted_at", null)
      .is("revoked_at", null);
    if (error) {
      return NextResponse.json({ error: "Révocation impossible." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "resend") {
    // Revoke old + create new for same email/role
    const { data: previous } = await ctx.admin
      .from("organization_invitations")
      .select("email, role, accepted_at, revoked_at")
      .eq("id", id)
      .eq("organization_id", ctx.membership.organizationId)
      .maybeSingle();
    if (!previous) {
      return NextResponse.json({ error: "Invitation introuvable." }, { status: 404 });
    }
    if (previous.accepted_at) {
      return NextResponse.json({ error: "Cette invitation a déjà été acceptée." }, { status: 409 });
    }
    await ctx.admin
      .from("organization_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id)
      .is("accepted_at", null);
    const created = await createInvitation(ctx.admin, {
      organizationId: ctx.membership.organizationId,
      email: previous.email,
      role: previous.role,
      invitedBy: ctx.authUser.id,
    });
    if (!created.ok) {
      return NextResponse.json({ error: created.error }, { status: created.status });
    }
    const origin = appOrigin(request);
    const acceptUrl = `${origin}/parametres/equipe?invite=${encodeURIComponent(created.invitation.acceptToken!)}`;
    let emailSent = false;
    if (mailConfig()) {
      const mailed = await sendMail({
        to: created.invitation.email,
        subject: `Invitation Commercia AI — ${ctx.membership.orgName}`,
        html: organizationInviteEmail({
          organizationName: ctx.membership.orgName,
          roleLabel: ROLE_LABEL[created.invitation.role] ?? created.invitation.role,
          acceptUrl,
          expiresAt: created.invitation.expiresAt,
        }),
      });
      emailSent = mailed.ok;
    }
    return NextResponse.json({
      invitation: {
        id: created.invitation.id,
        email: created.invitation.email,
        role: created.invitation.role,
        expiresAt: created.invitation.expiresAt,
        acceptUrl,
        emailSent,
      },
      notice: emailSent
        ? "Invitation renvoyée par e-mail. Conservez aussi le lien (affiché une seule fois)."
        : "Copiez le nouveau lien d'invitation. Le jeton n'est affiché qu'une seule fois.",
    });
  }

  return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
}
