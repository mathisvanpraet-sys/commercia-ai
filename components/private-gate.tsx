import { io } from "next/cache";
import { redirect } from "next/navigation";
import { localAccountsAllowed } from "@/lib/server/local-accounts";
import { currentUser } from "@/lib/server/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Auth gate for private App Router segments.
 * Supabase Auth compares JWT expiry with Date.now() inside getUser().
 * With cacheComponents + partialPrefetching, that clock read after cookies()
 * still fails runtime prerender unless we opt out via await io() first.
 * Layouts already wrap this in <Suspense>.
 */
export async function PrivateGate({ children }: { children: React.ReactNode }) {
  // Exclude auth (and any Date.now inside auth-js) from the prerender shell.
  await io();

  if (localAccountsAllowed()) {
    const localUser = await currentUser();
    if (localUser) return children;
  }
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) redirect("/connexion?next=/dashboard");
  return children;
}
