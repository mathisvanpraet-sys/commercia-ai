"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ORGANIZATION_CHANGED_EVENT,
  orgFetch,
  parseOrgApiError,
  writeConfirmedOrganizationId,
} from "@/lib/org/org-api";
import { clearOrganizationClientState } from "@/lib/org/org-switch";
import type { PublicMembershipChoice } from "@/lib/org/active-membership";

type MembershipChoice = PublicMembershipChoice & {
  usable?: boolean;
  suspended?: boolean;
  accessible?: boolean;
};

const ROLE_LABEL: Record<string, string> = {
  owner: "Propriétaire",
  admin: "Admin",
  editor: "Éditeur",
  viewer: "Lecteur",
};

export function OrganizationSwitcher() {
  const [memberships, setMemberships] = useState<MembershipChoice[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await orgFetch("/api/org/memberships");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const parsed = parseOrgApiError(response.status, data);
        setMemberships([]);
        setActiveId(null);
        setError(parsed.status === 409 || parsed.status === 403 || parsed.status === 404 || parsed.status === 410 ? parsed.error : "");
        setReady(true);
        return;
      }
      const rows = Array.isArray(data.memberships) ? (data.memberships as MembershipChoice[]) : [];
      setMemberships(rows);
      const nextActive =
        typeof data.activeOrganizationId === "string" ? data.activeOrganizationId : null;
      setActiveId(nextActive);
      if (nextActive) writeConfirmedOrganizationId(nextActive);
      else if (data.selectionRequired || (typeof data.status === "number" && data.status >= 400)) {
        writeConfirmedOrganizationId(null);
      }
      if (typeof data.status === "number" && data.status >= 400 && typeof data.error === "string") {
        setError(data.error);
      } else {
        setError("");
      }
    } catch {
      setMemberships([]);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    function onChange() {
      void load();
    }
    window.addEventListener(ORGANIZATION_CHANGED_EVENT, onChange);
    return () => {
      cancelled = true;
      window.removeEventListener(ORGANIZATION_CHANGED_EVENT, onChange);
    };
  }, [load]);

  const usable = memberships.filter((membership) => membership.usable === true && !membership.suspended);
  const hasSuspended = memberships.some((membership) => membership.suspended);
  if (!ready) return null;
  if (usable.length <= 1 && !error && !hasSuspended) return null;
  if (usable.length <= 1) {
    return (
      <div className="mt-5 rounded-[1.25rem] border border-line bg-white/5 p-3">
        {hasSuspended ? (
          <p className="text-[11px] text-warm">
            Une organisation suspendue reste inaccessible tant qu&apos;elle n&apos;est pas rétablie.
          </p>
        ) : null}
        {error ? <p className="text-[11px] text-warm">{error}</p> : null}
      </div>
    );
  }

  async function selectOrganization(organizationId: string) {
    const allowed = usable.some((membership) => membership.id === organizationId);
    if (!allowed) {
      setError("Cette organisation n'est pas accessible avec ce compte.");
      writeConfirmedOrganizationId(null);
      return;
    }
    setBusy(true);
    setError("");
    const response = await orgFetch("/api/org/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      const parsed = parseOrgApiError(response.status, data);
      setError(parsed.error);
      writeConfirmedOrganizationId(null);
      return;
    }
    clearOrganizationClientState();
    writeConfirmedOrganizationId(organizationId);
    setActiveId(organizationId);
    window.location.reload();
  }

  return (
    <div className="mt-5 rounded-[1.25rem] border border-line bg-white/5 p-3">
      <label className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-turquoise">
        Organisation active
        <select
          className="mt-2 min-h-11 w-full rounded-2xl border border-line bg-[rgba(10,14,34,0.96)] px-3 text-sm text-ink"
          value={activeId ?? ""}
          disabled={busy}
          onChange={(event) => {
            const next = event.target.value;
            if (next) void selectOrganization(next);
          }}
        >
          <option value="">Sélectionnez une organisation</option>
          {usable.map((membership) => (
            <option key={membership.id} value={membership.id}>
              {membership.name} · {ROLE_LABEL[membership.role] ?? membership.role}
            </option>
          ))}
        </select>
      </label>
      {memberships.some((membership) => membership.suspended) ? (
        <p className="mt-2 text-[11px] text-warm">
          Une organisation suspendue reste inaccessible tant qu&apos;elle n&apos;est pas rétablie.
        </p>
      ) : null}
      {error ? <p className="mt-2 text-[11px] text-warm">{error}</p> : null}
    </div>
  );
}
