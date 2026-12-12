import type { PlanId } from "@/lib/catalog";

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
};

export type Creation = {
  id: string;
  tool: string;
  title: string;
  content: string;
  demo: boolean;
  createdAt: string;
};

async function send(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "La demande a échoué.");
  }
  return data;
}

export async function fetchAccount() {
  const response = await fetch("/api/account", { credentials: "same-origin" });
  if (response.status === 401) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return null;
  return (data.account ?? null) as Account | null;
}

export async function registerAccount(input: { name: string; email: string; password: string }) {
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
