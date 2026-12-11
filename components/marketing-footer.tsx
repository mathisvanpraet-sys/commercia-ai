import Link from "next/link";
import { Logo } from "@/components/logo";

export function MarketingFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between">
        <Logo />
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
          <Link href="/tarifs" className="hover:text-ink">
            Abonnements
          </Link>
          <Link href="/connexion" className="hover:text-ink">
            Connexion
          </Link>
          <Link href="/inscription" className="hover:text-ink">
            Inscription
          </Link>
          <Link href="/dashboard" className="hover:text-ink">
            Tableau de bord
          </Link>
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
            Conditions
          </Link>
          <Link href="/cookies" className="hover:text-ink">
            Cookies
          </Link>
        </nav>
        <p className="text-sm text-muted">© 2026 Commercia AI</p>
      </div>
    </footer>
  );
}
