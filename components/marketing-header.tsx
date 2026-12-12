"use client";

import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/logo";

const nav = [
  { href: "/#fonctionnalites", label: "Fonctionnalités" },
  { href: "/#avantages", label: "Avantages" },
  { href: "/#demo", label: "Démo" },
  { href: "/#abonnements", label: "Abonnements" },
];

export function MarketingHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
        <Link href="/" aria-label="Commercia AI, accueil" onClick={() => setOpen(false)}>
          <Logo />
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-muted md:flex">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="transition hover:text-ink">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/connexion" className="btn-secondary hidden px-4 py-2.5 sm:inline-flex">
            Connexion
          </Link>
          <Link href="/inscription" className="btn-primary px-4 py-2.5">
            S&apos;inscrire
          </Link>
          <button
            type="button"
            className="rounded-full border border-line bg-white px-3 py-2 text-sm font-medium md:hidden"
            aria-expanded={open}
            aria-label="Ouvrir le menu"
            onClick={() => setOpen((value) => !value)}
          >
            Menu
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-line bg-white/95 px-5 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-sm">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-xl px-3 py-2 text-muted hover:bg-sand hover:text-ink"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/connexion"
              className="rounded-xl px-3 py-2 font-medium text-ink hover:bg-sand"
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
