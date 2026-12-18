import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export function LegalPage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <main id="contenu-principal" tabIndex={-1} className="mx-auto max-w-3xl px-5 py-16 outline-none">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Brouillon à vérifier</p>
        <h1 className="page-title mt-3 font-display tracking-tight">{title}</h1>
        <aside
          className="mt-6 rounded-2xl border border-warm/40 bg-warm/10 px-4 py-3 text-sm leading-6 text-ink"
          role="status"
        >
          <strong className="font-semibold">Non publié / non opposable.</strong> Ce texte est un
          brouillon technique. Les champs entre crochets (raison sociale, SIRET, adresse, contact)
          doivent être complétés et validés par un conseil avant toute ouverture commerciale. Aucune
          identité d&apos;entreprise n&apos;est inventée ici.
        </aside>
        <div className="mt-8 space-y-4 text-sm leading-7 text-muted">{children}</div>
      </main>
      <MarketingFooter />
    </div>
  );
}
