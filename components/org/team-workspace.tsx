"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { BUSINESS_ORG_LIMITS, type OrgRole } from "@/lib/org/limits";
import { ORGANIZATION_CHANGED_EVENT, orgFetch, parseOrgApiError } from "@/lib/org/org-api";

type Member = {
  userId: string;
  role: OrgRole;
  joinedAt: string;
  email?: string;
  name?: string;
};

type Invitation = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  status: string;
};

const ROLE_LABEL: Record<string, string> = {
  owner: "Propriétaire",
  admin: "Admin",
  editor: "Éditeur",
  viewer: "Lecteur",
};

export function TeamWorkspace() {
  const search = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [orgName, setOrgName] = useState("");
  const [role, setRole] = useState<OrgRole | "">("");
  const [billingUserId, setBillingUserId] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "editor" | "viewer">("editor");
  const [acceptUrl, setAcceptUrl] = useState("");
  const [acceptExpiresAt, setAcceptExpiresAt] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [orgRes, invRes] = await Promise.all([
        orgFetch("/api/org"),
        orgFetch("/api/org/invitations"),
      ]);
      const orgData = await orgRes.json();
      const invData = await invRes.json();
      if (!orgRes.ok) {
        const parsed = parseOrgApiError(orgRes.status, orgData);
        const fix =
          typeof orgData.diag?.fixSql === "string"
            ? ` → appliquer ${orgData.diag.fixSql} sur Preview`
            : orgData.code === "org_service_role_grant_missing"
              ? " → appliquer supabase/fix-org-service-role-grants-v1.sql sur Preview"
              : "";
        setOrgName("");
        setRole("");
        setBillingUserId("");
        setMembers([]);
        setInvitations([]);
        setError((parsed.error || "Accès équipe indisponible.") + fix);
        setLoading(false);
        return;
      }
      setOrgName(orgData.organization?.name ?? "");
      setRole(orgData.organization?.role ?? "");
      setBillingUserId(orgData.organization?.billingUserId ?? "");
      setMembers(orgData.members ?? []);
      if (invRes.ok) setInvitations(invData.invitations ?? []);
    } catch {
      setOrgName("");
      setRole("");
      setBillingUserId("");
      setMembers([]);
      setInvitations([]);
      setError("Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    function onOrganizationChanged() {
      setMembers([]);
      setInvitations([]);
      setRole("");
      setOrgName("");
      setBillingUserId("");
      void load();
    }
    window.addEventListener(ORGANIZATION_CHANGED_EVENT, onOrganizationChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(ORGANIZATION_CHANGED_EVENT, onOrganizationChanged);
    };
  }, [load]);

  const inviteFromUrl = search.get("invite");
  const urlInviteToken = inviteFromUrl && inviteFromUrl.length >= 20 ? inviteFromUrl : null;
  const [dismissedInviteToken, setDismissedInviteToken] = useState<string | null>(null);
  // Require explicit confirm — do not auto-accept (Referer / accidental open).
  const pendingInviteToken =
    urlInviteToken && dismissedInviteToken !== urlInviteToken ? urlInviteToken : null;

  async function resolveInvite(action: "accept" | "refuse") {
    if (!pendingInviteToken) return;
    setBusy(true);
    setError("");
    const response = await orgFetch(
      action === "accept" ? "/api/org/invitations/accept" : "/api/org/invitations/refuse",
      {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: pendingInviteToken }),
      },
    );
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || (action === "accept" ? "Acceptation impossible." : "Refus impossible."));
      return;
    }
    setDismissedInviteToken(pendingInviteToken);
    setInfo(
      action === "accept"
        ? "Invitation acceptée. Bienvenue dans l'équipe."
        : "Invitation refusée. Aucune organisation n'a été créée.",
    );
    if (action === "accept") await load();
    // Clear token from URL without full reload.
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("invite");
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }

  async function invite(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setAcceptUrl("");
    setAcceptExpiresAt("");
    setCopied(false);
    const response = await orgFetch("/api/org/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role: inviteRole }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Invitation impossible.");
      return;
    }
    setAcceptUrl(data.invitation?.acceptUrl ?? "");
    setAcceptExpiresAt(data.invitation?.expiresAt ?? "");
    setInfo(data.notice || "Invitation créée.");
    setEmail("");
    await load();
  }

  async function copyInviteLink() {
    if (!acceptUrl) return;
    try {
      await navigator.clipboard.writeText(acceptUrl);
      setCopied(true);
      setInfo("Lien copié dans le presse-papiers.");
    } catch {
      setError("Impossible de copier automatiquement. Sélectionnez le lien manuellement.");
    }
  }

  async function changeRole(userId: string, next: OrgRole) {
    if (!confirm(`Changer le rôle de ce membre en « ${ROLE_LABEL[next]} » ?`)) return;
    setBusy(true);
    const response = await orgFetch("/api/org/members", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role: next }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Modification impossible.");
      return;
    }
    await load();
  }

  async function removeMember(userId: string) {
    if (!confirm("Retirer ce collaborateur de l'organisation ?")) return;
    setBusy(true);
    const response = await orgFetch("/api/org/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Retrait impossible.");
      return;
    }
    await load();
  }

  async function invitationAction(id: string, action: "revoke" | "resend") {
    setBusy(true);
    const response = await orgFetch("/api/org/invitations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Action impossible.");
      return;
    }
    if (data.invitation?.acceptUrl) setAcceptUrl(data.invitation.acceptUrl);
    await load();
  }

  const canInvite = role === "owner" || role === "admin";

  if (loading) {
    return <p className="text-sm text-muted">Chargement de l&apos;équipe…</p>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="surface-card p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise">Business</p>
        <h1 className="page-title mt-1 font-display">Équipe</h1>
        <p className="mt-3 text-sm text-muted">
          {orgName ? (
            <>
              Organisation <strong className="text-ink">{orgName}</strong>
              {role ? ` · votre rôle : ${ROLE_LABEL[role]}` : null}
            </>
          ) : (
            "Gérez les collaborateurs de votre compte Business."
          )}
        </p>
        <p className="mt-2 text-xs text-muted">
          Limite {BUSINESS_ORG_LIMITS.maxMembers} membres · invitations valides{" "}
          {BUSINESS_ORG_LIMITS.invitationTtlDays} jours · quotas IA partagés sur le compte propriétaire.
        </p>
        {pendingInviteToken ? (
          <div className="mt-4 rounded-2xl border border-accent/40 bg-accent-soft/40 p-4 text-sm">
            <p className="font-medium text-ink">Invitation en attente</p>
            <p className="mt-1 text-muted">
              Confirmez pour rejoindre l&apos;organisation, ou refusez sans créer de compte d&apos;équipe.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary text-xs disabled:opacity-60"
                disabled={busy}
                onClick={() => void resolveInvite("accept")}
              >
                Accepter
              </button>
              <button
                type="button"
                className="btn-secondary text-xs disabled:opacity-60"
                disabled={busy}
                onClick={() => void resolveInvite("refuse")}
              >
                Refuser
              </button>
            </div>
          </div>
        ) : null}
        {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
        {info ? <p className="mt-4 text-sm text-turquoise">{info}</p> : null}
        <p className="mt-3 text-xs text-muted">
          Le transfert de propriété n&apos;est pas disponible dans cette version.
        </p>
        {acceptUrl ? (
          <div className="mt-4 rounded-2xl border border-line bg-white/5 p-4 text-sm">
            <p className="font-medium">Lien d&apos;invitation</p>
            <p className="mt-1 text-xs text-muted">
              Affiché une seule fois. Expire{" "}
              {acceptExpiresAt
                ? `le ${new Date(acceptExpiresAt).toLocaleDateString("fr-FR")}`
                : `sous ${BUSINESS_ORG_LIMITS.invitationTtlDays} jours`}
              .
            </p>
            <p className="mt-2 break-all rounded-xl bg-black/20 px-3 py-2 font-mono text-xs">{acceptUrl}</p>
            <button type="button" className="btn-secondary mt-3 text-xs" onClick={() => void copyInviteLink()}>
              {copied ? "Copié" : "Copier le lien"}
            </button>
          </div>
        ) : null}
        <p className="mt-4 text-sm">
          <Link href="/parametres" className="font-semibold text-accent">
            ← Paramètres
          </Link>
        </p>
      </section>

      {canInvite ? (
        <section className="surface-card p-5 md:p-6">
          <h2 className="font-display text-xl">Inviter un collaborateur</h2>
          <form onSubmit={invite} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="email@commerce.fr"
              className="field text-sm"
            />
            <select
              className="field text-sm"
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as typeof inviteRole)}
            >
              {role === "owner" ? <option value="admin">Admin</option> : null}
              <option value="editor">Éditeur</option>
              <option value="viewer">Lecteur</option>
            </select>
            <button type="submit" disabled={busy} className="btn-primary disabled:opacity-60">
              Inviter
            </button>
          </form>
        </section>
      ) : null}

      <section className="surface-card p-5 md:p-6">
        <h2 className="font-display text-xl">Collaborateurs</h2>
        <div className="mt-4 space-y-3">
          {members.map((member) => (
            <div
              key={member.userId}
              className="flex flex-col gap-3 rounded-2xl border border-line bg-white/5 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium">{member.name || member.email || member.userId.slice(0, 8)}</p>
                <p className="text-xs text-muted">{member.email}</p>
                <p className="mt-1 text-xs text-muted">
                  Depuis {new Date(member.joinedAt).toLocaleDateString("fr-FR")}
                  {member.userId === billingUserId ? " · propriétaire du compte" : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-deep">
                  {ROLE_LABEL[member.role] ?? member.role}
                </span>
                {canInvite &&
                member.role !== "owner" &&
                !(member.role === "admin" && role !== "owner") ? (
                  <>
                    <select
                      className="field py-1 text-xs"
                      value={member.role}
                      onChange={(event) => void changeRole(member.userId, event.target.value as OrgRole)}
                    >
                      {role === "owner" ? <option value="admin">Admin</option> : null}
                      <option value="editor">Éditeur</option>
                      <option value="viewer">Lecteur</option>
                    </select>
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      onClick={() => void removeMember(member.userId)}
                    >
                      Retirer
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
          {!members.length ? <p className="text-sm text-muted">Aucun membre.</p> : null}
        </div>
      </section>

      <section className="surface-card p-5 md:p-6">
        <h2 className="font-display text-xl">Invitations</h2>
        <div className="mt-4 space-y-3">
          {invitations.map((invitation) => (
            <div
              key={invitation.id}
              className="flex flex-col gap-2 rounded-2xl border border-line bg-white/5 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium">{invitation.email}</p>
                <p className="text-xs text-muted">
                  {ROLE_LABEL[invitation.role] ?? invitation.role} · {invitation.status} · expire{" "}
                  {new Date(invitation.expiresAt).toLocaleDateString("fr-FR")}
                </p>
              </div>
              {canInvite && invitation.status === "pending" ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => void invitationAction(invitation.id, "resend")}
                  >
                    Renvoyer
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => void invitationAction(invitation.id, "revoke")}
                  >
                    Révoquer
                  </button>
                </div>
              ) : null}
            </div>
          ))}
          {!invitations.length ? <p className="text-sm text-muted">Aucune invitation.</p> : null}
        </div>
      </section>
    </div>
  );
}
