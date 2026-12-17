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
        <h1 className="mt-3 font-display text-5xl tracking-tight">{title}</h1>
        <div className="mt-8 space-y-4 text-sm leading-7 text-muted">{children}</div>
      </main>
      <MarketingFooter />
    </div>
  );
}
