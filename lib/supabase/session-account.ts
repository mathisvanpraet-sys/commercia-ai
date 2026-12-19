import type { User } from "@supabase/supabase-js";
import { authErrorMessage } from "@/lib/auth/errors";
import { getPlan } from "@/lib/catalog";
import type { Account } from "@/lib/account";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";

export { authErrorMessage };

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
    previewSimulation: isPreviewAiSpendLocked(),
  };
}

