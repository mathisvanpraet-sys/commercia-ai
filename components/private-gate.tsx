import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function PrivateGate({ children }: { children: React.ReactNode }) {
  const localUser = await currentUser();
  if (localUser) return children;
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) redirect("/connexion");
  return children;
}
