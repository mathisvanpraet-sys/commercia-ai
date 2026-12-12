import type { User } from "@supabase/supabase-js";
import { getPlan } from "@/lib/catalog";
import type { Account } from "@/lib/account";

export function accountFromAuthUser(user: User): Account {
  const limit = getPlan("free").generations;
  const metadataName = user.user_metadata?.name;
  const name =
    typeof metadataName === "string" && metadataName.trim().length >= 2
      ? metadataName.trim()
      : user.email?.split("@")[0] || "Compte";
  return {
    name,
    email: user.email ?? "",
    shopName: "",
    plan: "free",
    mode: "demo",
    used: 0,
    limit,
    remaining: limit,
    emailVerified: Boolean(user.email_confirmed_at),
    isAdmin: false,
  };
}

export function authErrorMessage(code: string | undefined, message: string) {
  const text = message.toLowerCase();
  if (code === "user_already_exists" || text.includes("already registered")) {
    return "Un compte existe déjà avec cet e-mail.";
  }
  if (code === "email_not_confirmed" || text.includes("email not confirmed")) {
    return "Confirmez votre e-mail avant de vous connecter.";
  }
  if (code === "invalid_credentials" || text.includes("invalid login")) {
    return "E-mail ou mot de passe incorrect.";
  }
  return "L'opération a échoué. Réessayez.";
}
