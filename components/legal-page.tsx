import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export function LegalTodo({ label }: { label: string }) {
  return (
    <mark className="rounded-md bg-warm/20 px-1.5 py-0.5 font-semibold text-ink">
      À COMPLÉTER — {label}
    </mark>
  );
}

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
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Document à faire valider</p>
        <h1 className="page-title mt-3 font-display tracking-tight">{title}</h1>
        <aside
          className="mt-6 rounded-2xl border border-warm/40 bg-warm/10 px-4 py-3 text-sm leading-6 text-ink"
          role="status"
        >
          <strong className="font-semibold">Non publié / non opposable.</strong> Ce texte est un
          brouillon préparé pour examen juridique. Les mentions{" "}
          <strong>À COMPLÉTER</strong> signalent une information réelle encore manquante. Aucune
          identité d&apos;entreprise, aucun SIRET et aucune adresse n&apos;ont été inventés. Ce
          document ne doit pas être présenté comme validé.
        </aside>
        <div className="mt-8 space-y-4 text-sm leading-7 text-muted">{children}</div>
      </main>
      <MarketingFooter />
    </div>
  );
}
