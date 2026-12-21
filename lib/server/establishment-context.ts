import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { OrgRole } from "@/lib/org/limits";
import {
  mergeEstablishmentIntoFields,
  toolUsesEstablishmentContext,
} from "@/lib/org/establishment-prompt";
import { canOrgRole } from "@/lib/org/permissions";
import { resolveMembershipForUser } from "@/lib/server/org";

export type ServerEstablishmentContext = {
  id: string;
  organizationId: string;
  name: string;
  address: string;
  postalCode: string;
  city: string;
  phone: string;
  email: string;
  sector: string;
  description: string;
  commercialInfo: string;
  brandPrimary: string;
  brandSecondary: string;
  logoUrl: string;
};

export { mergeEstablishmentIntoFields, toolUsesEstablishmentContext };

/**
 * Load establishment by id after verifying the user is a member of its organization.
 * Never trust client-supplied establishment fields — only the id.
 */
export async function loadEstablishmentForUser(
  admin: SupabaseClient,
  userId: string,
  establishmentId: string | null | undefined,
): Promise<
  | {
      ok: true;
      establishment: ServerEstablishmentContext | null;
      role: OrgRole | null;
      organizationId: string | null;
    }
  | { ok: false; status: number; error: string }
> {
  const id = typeof establishmentId === "string" ? establishmentId.trim() : "";
  const resolved = await resolveMembershipForUser(admin, userId);
  if (!resolved.ok) {
    if ("none" in resolved && resolved.none) {
      if (!id) return { ok: true, establishment: null, role: null, organizationId: null };
      return { ok: false, status: 403, error: "Établissement inaccessible hors organisation." };
    }
    return { ok: false, status: resolved.status, error: resolved.error };
  }
  if (!id) {
    return {
      ok: true,
      establishment: null,
      role: resolved.membership.role,
      organizationId: resolved.membership.organizationId,
    };
  }
  const membership = resolved.membership;

  const { data, error } = await admin
    .from("establishments")
    .select(
      "id, organization_id, name, address, postal_code, city, phone, email, sector, description, commercial_info, brand_primary, brand_secondary, logo_url, archived_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, status: 404, error: "Établissement introuvable." };
  }
  if (data.organization_id !== membership.organizationId) {
    return { ok: false, status: 403, error: "Cet établissement n'appartient pas à votre organisation." };
  }
  if (data.archived_at) {
    return { ok: false, status: 410, error: "Cet établissement est archivé." };
  }

  return {
    ok: true,
    role: membership.role,
    organizationId: membership.organizationId,
    establishment: {
      id: data.id,
      organizationId: data.organization_id,
      name: String(data.name ?? ""),
      address: String(data.address ?? ""),
      postalCode: String(data.postal_code ?? ""),
      city: String(data.city ?? ""),
      phone: String(data.phone ?? ""),
      email: String(data.email ?? ""),
      sector: String(data.sector ?? ""),
      description: String(data.description ?? ""),
      commercialInfo: String(data.commercial_info ?? ""),
      brandPrimary: String(data.brand_primary ?? "#0f172a"),
      brandSecondary: String(data.brand_secondary ?? "#38bdf8"),
      logoUrl: String(data.logo_url ?? ""),
    },
  };
}

export function assertCanGenerateWithOrgRole(role: OrgRole | null) {
  if (!role) return { ok: true as const };
  if (!canOrgRole(role, "content.generate")) {
    return {
      ok: false as const,
      status: 403,
      error: "Votre rôle (lecteur) ne permet pas de lancer des générations.",
    };
  }
  return { ok: true as const };
}

export function parseEstablishmentId(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const value = (body as Record<string, unknown>).establishmentId;
  if (typeof value !== "string") return null;
  const id = value.trim();
  return id || null;
}
