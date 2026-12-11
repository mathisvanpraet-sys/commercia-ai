import Link from "next/link";
import { Logo } from "@/components/logo";

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
        <Link href="/" aria-label="Commercia AI, accueil">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-muted md:flex">
          <Link href="/#fonctionnalites" className="transition hover:text-ink">
            Fonctionnalités
          </Link>
          <Link href="/#avantages" className="transition hover:text-ink">
            Avantages
          </Link>
          <Link href="/#demo" className="transition hover:text-ink">
            Démo
          </Link>
          <Link href="/#abonnements" className="transition hover:text-ink">
            Abonnements
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/connexion" className="btn-secondary px-4 py-2.5">
            Connexion
          </Link>
          <Link href="/inscription" className="btn-primary px-4 py-2.5">
            S&apos;inscrire
          </Link>
        </div>
      </div>
    </header>
  );
}
