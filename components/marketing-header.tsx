"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";

const nav = [
  { href: "/#fonctionnalites", label: "Fonctionnalités" },
  { href: "/#avantages", label: "Avantages" },
  { href: "/#demo", label: "Démo" },
  { href: "/#abonnements", label: "Abonnements" },
];

export function MarketingHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.classList.toggle("nav-open", open);
    return () => document.body.classList.remove("nav-open");
  }, [open]);

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur-xl pt-[env(safe-area-inset-top,0)]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
        <Link href="/" aria-label="Commercia AI, accueil" onClick={() => setOpen(false)} className="min-w-0">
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
          <Link href="/connexion" className="btn-secondary hidden px-4 py-2.5 sm:inline-flex">
            Connexion
          </Link>
          <Link href="/inscription" className="btn-primary px-3 py-2.5 text-sm sm:px-4">
            S&apos;inscrire
          </Link>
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
            <Link
              href="/connexion"
              className="min-h-11 rounded-xl px-3 py-3 font-medium text-ink hover:bg-white/5 sm:hidden"
              onClick={() => setOpen(false)}
            >
              Connexion
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
