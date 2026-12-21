import "server-only";
import { cookies, headers } from "next/headers";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  ACTIVE_ORGANIZATION_HEADER,
  parseRequestedOrganizationId,
  requestedOrganizationIdState,
} from "@/lib/org/active-membership";

const ACTIVE_ORGANIZATION_MAX_AGE = 60 * 60 * 24 * 180;

export async function readRequestedOrganizationId(): Promise<{
  present: boolean;
  id: string | null;
}> {
  try {
    const headerStore = await headers();
    const headerValue = headerStore.get(ACTIVE_ORGANIZATION_HEADER);
    const fromHeader = requestedOrganizationIdState(headerValue);
    if (fromHeader.present) return fromHeader;

    const cookieStore = await cookies();
    return requestedOrganizationIdState(cookieStore.get(ACTIVE_ORGANIZATION_COOKIE)?.value ?? null);
  } catch {
    return { present: false, id: null };
  }
}

export function activeOrganizationCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: ACTIVE_ORGANIZATION_MAX_AGE,
  };
}

export async function writeActiveOrganizationCookie(organizationId: string) {
  const parsed = parseRequestedOrganizationId(organizationId);
  if (!parsed) return false;
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_ORGANIZATION_COOKIE, parsed, activeOrganizationCookieOptions());
  return true;
}

export async function clearActiveOrganizationCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_ORGANIZATION_COOKIE);
}
