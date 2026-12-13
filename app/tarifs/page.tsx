import { Suspense } from "react";
import { BillingReturnNotice } from "@/components/billing-return-notice";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingGrid } from "@/components/pricing-grid";

export default function TarifsPage() {
  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <main className="mx-auto max-w-7xl px-5 py-16">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Abonnements</p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl tracking-tight">
          Une offre pour chaque rythme de publication.
        </h1>
        <p className="mt-4 max-w-2xl text-muted">
          Free pour essayer. Premium pour les promotions et TikTok. Pro pour le calendrier et l&apos;Assistant.
          Business offre les mêmes outils que Pro avec 1 000 générations. La gestion multi-établissements et les
          comptes multiples ne sont pas encore ouverts.
        </p>
        <Suspense fallback={null}>
          <BillingReturnNotice kind="cancel" />
        </Suspense>
        <div className="mt-10">
          <PricingGrid />
        </div>
        <div className="mt-10 overflow-x-auto rounded-3xl border border-line bg-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="px-5 py-4 font-medium">Fonction</th>
                <th className="px-5 py-4 font-medium">Free</th>
                <th className="px-5 py-4 font-medium">Premium</th>
                <th className="px-5 py-4 font-medium">Pro</th>
                <th className="px-5 py-4 font-medium">Business</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Prix / mois", "0 €", "59,90 €", "149,90 €", "299,90 €"],
                ["Générations / mois", "5", "80", "300", "1 000"],
                ["Instagram et Facebook", "Oui", "Oui", "Oui", "Oui"],
                ["Descriptions", "Oui", "Oui", "Oui", "Oui"],
                ["Promotions", "Non", "Oui", "Oui", "Oui"],
                ["Idées TikTok", "Non", "Oui", "Oui", "Oui"],
                ["Calendrier", "Non", "Non", "Oui", "Oui"],
                ["Assistant marketing", "Non", "Non", "Oui", "Oui"],
                ["Plusieurs établissements", "Non", "Non", "Non", "En préparation"],
                ["Plusieurs utilisateurs", "Non", "Non", "Non", "En préparation"],
                ["Outils marketing avancés", "Non", "Non", "Non", "En préparation"],
              ].map((row) => (
                <tr key={row[0]} className="border-t border-line">
                  {row.map((cell, index) => (
                    <td key={`${row[0]}-${index}`} className="px-5 py-3">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
