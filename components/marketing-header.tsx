"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { fetchAccount } from "@/lib/account";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const nav = [
  { href: "/#fonctionnalites", label: "Fonctionnalités" },
  { href: "/#avantages", label: "Avantages" },
  { href: "/#demo", label: "Démo" },
  { href: "/tarifs", label: "Tarifs" },
  { href: "/aide", label: "Aide" },
  { href: "/guide", label: "Guide" },
  { href: "/contact", label: "Contact" },
];

type AuthState = "loading" | "guest" | "signed_in";

export function MarketingHeader() {
  const [open, setOpen] = useState(false);
  const [auth, setAuth] = useState<AuthState>("loading");

  useEffect(() => {
    document.body.classList.toggle("nav-open", open);
    return () => document.body.classList.remove("nav-open");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const account = await fetchAccount();
        if (!cancelled) setAuth(account ? "signed_in" : "guest");
      } catch {
        if (!cancelled) setAuth("guest");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function signOut() {
    const supabase = createSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    window.location.assign("/");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur-xl pt-[env(safe-area-inset-top,0)]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
        <Link href="/" aria-label="Commercia AI, accueil" onClick={() => setOpen(false)} className="min-w-0 shrink">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-muted md:flex">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="transition hover:text-ink">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          {auth === "signed_in" ? (
            <>
              <span className="hidden sm:inline-flex">
                <Link href="/dashboard" className="btn-secondary px-4 py-2.5">
                  Tableau de bord
                </Link>
              </span>
              <Link href="/parametres" className="btn-primary px-3 py-2.5 text-sm sm:px-4">
                Mon compte
              </Link>
              <button
                type="button"
                className="chip hidden md:inline-flex"
                onClick={() => void signOut()}
              >
                Déconnexion
              </button>
            </>
          ) : (
            <>
              {/* Wrap: .btn-* sets display:inline-flex and would ignore Tailwind `hidden`. */}
              <span className={`hidden sm:inline-flex ${auth === "loading" ? "pointer-events-none opacity-60" : ""}`}>
                <Link href="/connexion" className="btn-secondary px-4 py-2.5">
                  Connexion
                </Link>
              </span>
              <span
                className={`hidden min-[400px]:inline-flex ${auth === "loading" ? "pointer-events-none opacity-60" : ""}`}
              >
                <Link href="/inscription" className="btn-primary px-3 py-2.5 text-sm sm:px-4">
                  S&apos;inscrire
                </Link>
              </span>
            </>
          )}
          <button
            type="button"
            className="chip md:hidden"
            aria-expanded={open}
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Fermer" : "Menu"}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-line bg-canvas/95 px-4 py-4 backdrop-blur-xl md:hidden">
          <nav className="flex flex-col gap-1 text-sm">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="min-h-11 rounded-xl px-3 py-3 text-muted hover:bg-white/5 hover:text-ink"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            {auth === "signed_in" ? (
              <>
                <Link
                  href="/dashboard"
                  className="min-h-11 rounded-xl px-3 py-3 font-medium text-ink hover:bg-white/5"
                  onClick={() => setOpen(false)}
                >
                  Tableau de bord
                </Link>
                <Link
                  href="/outils/instagram"
                  className="min-h-11 rounded-xl px-3 py-3 font-medium text-ink hover:bg-white/5"
                  onClick={() => setOpen(false)}
                >
                  Mes outils
                </Link>
                <Link
                  href="/parametres"
                  className="min-h-11 rounded-xl px-3 py-3 font-medium text-ink hover:bg-white/5"
                  onClick={() => setOpen(false)}
                >
                  Mon compte
                </Link>
                <button
                  type="button"
                  className="min-h-11 rounded-xl px-3 py-3 text-left font-medium text-ink hover:bg-white/5"
                  onClick={() => void signOut()}
                >
                  Déconnexion
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/connexion"
                  className="min-h-11 rounded-xl px-3 py-3 font-medium text-ink hover:bg-white/5"
                  onClick={() => setOpen(false)}
                >
                  Connexion
                </Link>
                <Link
                  href="/inscription"
                  className="min-h-11 rounded-xl px-3 py-3 font-medium text-ink hover:bg-white/5"
                  onClick={() => setOpen(false)}
                >
                  Inscription
                </Link>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
