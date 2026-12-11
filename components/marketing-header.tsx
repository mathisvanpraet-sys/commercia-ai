import Link from "next/link";
import { Logo } from "@/components/logo";

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line/80 bg-canvas/85 backdrop-blur-md">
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
          <Link href="/#abonnements" className="transition hover:text-ink">
            Abonnements
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href="/connexion"
            className="rounded-full px-4 py-2 text-sm font-medium text-ink transition hover:bg-sand"
          >
            Connexion
          </Link>
          <Link
            href="/inscription"
            className="rounded-full bg-pine px-4 py-2 text-sm font-semibold text-white transition hover:bg-pine-deep"
          >
            S'inscrire
          </Link>
        </div>
      </div>
    </header>
  );
}
