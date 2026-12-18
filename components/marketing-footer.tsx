"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { fetchAccount } from "@/lib/account";

export function MarketingFooter() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchAccount().then((account) => {
      if (!cancelled) setSignedIn(Boolean(account));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <footer className="border-t border-line bg-white/50">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm leading-6 text-muted">
            L&apos;assistant de contenu pensé pour les commerces indépendants qui veulent publier
            régulièrement, sans y passer leurs soirées.
          </p>
        </div>
        <nav className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm text-muted sm:grid-cols-3">
          <Link href="/tarifs" className="hover:text-ink">
            Abonnements
          </Link>
          <Link href="/aide" className="hover:text-ink">
            Aide
          </Link>
          <Link href="/guide" className="hover:text-ink">
            Guide testeurs
          </Link>
          {signedIn ? (
            <>
              <Link href="/dashboard" className="hover:text-ink">
                Tableau de bord
              </Link>
              <Link href="/outils/instagram" className="hover:text-ink">
                Mes outils
              </Link>
              <Link href="/retours" className="hover:text-ink">
                Vos retours
              </Link>
              <Link href="/parametres" className="hover:text-ink">
                Mon compte
              </Link>
            </>
          ) : (
            <>
              <Link href="/connexion" className="hover:text-ink">
                Connexion
              </Link>
              <Link href="/inscription" className="hover:text-ink">
                Inscription
              </Link>
            </>
          )}
          <Link href="/contact" className="hover:text-ink">
            Contact
          </Link>
          <Link href="/mentions-legales" className="hover:text-ink">
            Mentions légales
          </Link>
          <Link href="/confidentialite" className="hover:text-ink">
            Confidentialité
          </Link>
          <Link href="/conditions" className="hover:text-ink">
            CGU
          </Link>
          <Link href="/cgv" className="hover:text-ink">
            CGV
          </Link>
          <Link href="/cookies" className="hover:text-ink">
            Cookies
          </Link>
        </nav>
        <p className="text-sm text-muted md:text-right">© 2026 Commercia AI</p>
      </div>
    </footer>
  );
}
