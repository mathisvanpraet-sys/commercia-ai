import type { PlanId } from "@/lib/catalog";

/** Stripe billing signals for grace / payment-issue UI (server-computed). */
export type AccountBilling = {
  stripeStatus: string | null;
  graceExpiresAt: string | null;
  /** True only while past_due/unpaid and grace is still in the future. */
  paymentIssue: boolean;
  hasCustomer: boolean;
};

export type QuotaSlice = {
  used: number;
  limit: number;
  remaining: number;
};

export type AccountQuotas = {
  text: QuotaSlice;
  images: QuotaSlice;
  videos: QuotaSlice;
};

export type AccountOrganization = {
  id: string;
  role: "owner" | "admin" | "editor" | "viewer";
  billingUserId: string;
  /** Quotas and plan are those of the billing owner (shared pool). */
  sharedQuotas: true;
};

export type Account = {
  name: string;
  email: string;
  shopName: string;
  plan: PlanId;
  mode: "demo" | "live";
  used: number;
  limit: number;
  remaining: number;
  emailVerified: boolean;
  /** Server-computed only. Never trust a client-supplied flag. */
  isAdmin: boolean;
  billing?: AccountBilling;
  quotas?: AccountQuotas;
  /** Present when the user belongs to a Business organization. */
  organization?: AccountOrganization;
  /**
   * Present when memberships exist but the active organization cannot be billed.
   * Quotas must not fall back to the personal pool in that case.
   */
  orgBillingBlock?: {
    status: number;
    error: string;
    code?: string;
  };
  /**
   * Server-computed Preview lock. When true, generations are simulated and quotas are not debited.
   * Never trust a client-supplied value.
   */
  previewSimulation?: boolean;
};

export type Creation = {
  id: string;
  tool: string;
  title: string;
  content: string;
  demo: boolean;
  createdAt: string;
  /** Signed or data URL when content is an image creation. */
  imageUrl?: string | null;
  kind?: "text" | "image";
};

async function send(url: string, init?: RequestInit) {
  const { orgFetch } = await import("@/lib/org/org-api");
  const response = await orgFetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "La demande a échoué.");
  }
  return data;
}

export type FetchAccountResult = {
  account: Account | null;
  /** True when the session exists but /api/account failed (not a logout). */
  unavailable?: boolean;
  error?: string;
};

/** Distinguishes 401 (logged out) from 5xx/profile errors (authenticated but broken). */
export async function fetchAccountDetailed(): Promise<FetchAccountResult> {
  const { orgFetch } = await import("@/lib/org/org-api");
  const response = await orgFetch("/api/account");
  if (response.status === 401) return { account: null };
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      account: null,
      unavailable: true,
      error: typeof data.error === "string" ? data.error : "Compte temporairement indisponible.",
    };
  }
  return { account: (data.account ?? null) as Account | null };
}

export async function fetchAccount() {
  const result = await fetchAccountDetailed();
  return result.account;
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
  ageConfirmed: boolean;
}) {
  const data = await send("/api/auth/register", { method: "POST", body: JSON.stringify(input) });
  return data as { account: Account; confirmationRequired?: boolean };
}

export async function loginAccount(input: { email: string; password: string }) {
  const data = await send("/api/auth/login", { method: "POST", body: JSON.stringify(input) });
  return data.account as Account;
}

export async function logoutAccount() {
  await send("/api/auth/logout", { method: "POST" });
}

/** Resend signup confirmation (works without a session when Confirm Email is on). */
export async function resendSignupVerification(email: string) {
  const data = await send("/api/auth/verification", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  return data as { message: string };
}

export async function updateAccount(patch: Partial<Pick<Account, "name" | "shopName" | "mode">>) {
  const data = await send("/api/account", { method: "PATCH", body: JSON.stringify(patch) });
  return data.account as Account;
}

export async function fetchCreations(tool?: string) {
  const query = tool ? `?tool=${encodeURIComponent(tool)}` : "";
  const data = await send(`/api/creations${query}`);
  return data.creations as Creation[];
}

export async function removeCreation(id: string) {
  await send(`/api/creations/${id}`, { method: "DELETE" });
}

export async function duplicateCreation(id: string) {
  const data = await send(`/api/creations/${id}/duplicate`, { method: "POST" });
  return data.creation as Creation;
}

/** Opens Stripe Customer Portal to update payment method (régularisation). */
export async function openBillingPortal() {
  const data = await send("/api/billing/portal", { method: "POST" });
  const url = typeof data.url === "string" ? data.url : "";
  if (!url.startsWith("https://")) {
    throw new Error("Le portail de paiement n'a pas pu être ouvert.");
  }
  return url;
}
