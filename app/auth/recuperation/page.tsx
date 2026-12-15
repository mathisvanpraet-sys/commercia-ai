"use client";

import { useEffect, useState } from "react";
import {
  hasHashAuthCredential,
  hasHashAuthError,
  hasQueryAuthCredential,
  parseRecuperationHash,
  parseRecuperationSearch,
  recuperationApiCompletionPath,
  recuperationDestinationPath,
} from "@/lib/auth/recuperation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/**
 * Auth email callback landing page.
 * - Query `code` / `token_hash` → server API (route client + Set-Cookie)
 * - Hash `access_token` + `refresh_token` → browser client session
 * Never logs tokens.
 */
export default function AuthRecuperationPage() {
  const [status, setStatus] = useState("Ouverture du lien sécurisé…");

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const search = parseRecuperationSearch(window.location.search);
      const hash = parseRecuperationHash(window.location.hash);

      if (hasHashAuthError(hash)) {
        window.location.replace(recuperationDestinationPath({ type: hash.type, ok: false }));
        return;
      }

      if (hasQueryAuthCredential(search)) {
        setStatus("Validation du lien…");
        window.location.replace(
          recuperationApiCompletionPath({
            code: search.code,
            tokenHash: search.tokenHash,
            type: search.type,
          }),
        );
        return;
      }

      if (hasHashAuthCredential(hash)) {
        setStatus("Établissement de la session…");
        const supabase = createSupabaseBrowserClient();
        if (!supabase || !hash.accessToken || !hash.refreshToken) {
          window.location.replace(recuperationDestinationPath({ type: hash.type, ok: false }));
          return;
        }

        const { error } = await supabase.auth.setSession({
          access_token: hash.accessToken,
          refresh_token: hash.refreshToken,
        });
        if (cancelled) return;
        if (error) {
          window.location.replace(recuperationDestinationPath({ type: hash.type, ok: false }));
          return;
        }

        const { data, error: userError } = await supabase.auth.getUser();
        if (cancelled) return;
        if (userError || !data.user) {
          window.location.replace(recuperationDestinationPath({ type: hash.type, ok: false }));
          return;
        }

        // Drop tokens from the address bar before continuing.
        window.history.replaceState(null, "", window.location.pathname);
        window.location.replace(recuperationDestinationPath({ type: hash.type, ok: true }));
        return;
      }

      window.location.replace(recuperationDestinationPath({ type: search.type ?? hash.type, ok: false }));
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="flex min-h-[50vh] items-center justify-center px-6">
      <p className="text-sm text-muted" role="status">
        {status}
      </p>
    </main>
  );
}
