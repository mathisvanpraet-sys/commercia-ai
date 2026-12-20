import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { BillingReturnNotice } from "@/components/billing-return-notice";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingGrid } from "@/components/pricing-grid";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";
import { IMAGE_QUOTAS, TEXT_QUOTAS, VIDEO_QUOTAS } from "@/lib/billing/plan-access";

export const metadata: Metadata = {
  title: "Tarifs et abonnements",
  description:
    "Comparez Free, Premium, Pro et Business : quotas texte, images et vidéos pour commerces indépendants.",
};

const comparisonRows: string[][] = [
  ["Prix / mois", "0 €", "59,90 €", "149,90 €", "299,90 €"],
  ["Textes / mois", String(TEXT_QUOTAS.free), String(TEXT_QUOTAS.premium), String(TEXT_QUOTAS.pro), String(TEXT_QUOTAS.business)],
  ["Images / mois", String(IMAGE_QUOTAS.free), String(IMAGE_QUOTAS.premium), String(IMAGE_QUOTAS.pro), String(IMAGE_QUOTAS.business)],
  ["Vidéos / mois", String(VIDEO_QUOTAS.free), String(VIDEO_QUOTAS.premium), String(VIDEO_QUOTAS.pro), String(VIDEO_QUOTAS.business)],
  ["Découverte / Social Studio", "Oui", "Oui", "Oui", "Oui"],
  ["Textes d'accompagnement", "Oui", "Oui", "Oui", "Oui"],
  ["AI Design Studio & PLV Studio", "Non", "Oui", "Oui", "Oui"],
  ["Campaign Studio (campagnes perso. sur cet appareil)", "Non", "Oui", "Oui", "Oui"],
  ["Assistant Avis Clients", "Non", "Oui", "Oui", "Oui"],
  ["Smart Marketing Calendar (compte connecté)", "Non", "Non", "Oui", "Oui"],
  ["AI Video Studio (storyboard)", "Non", "Non", "Oui", "Oui"],
  ["Vidéos IA générées", "Non", "Non", "Indisponible", "Indisponible"],
  ["Shopify (connexion)", "Non", "Non", "Non", "Indisponible"],
  ["Business Center / établissements", "Non", "Non", "Non", "En développement"],
  ["Multi-utilisateurs (équipe)", "Non", "Non", "Non", "En développement"],
  ["Campagnes d'équipe enregistrées", "Non", "Non", "Non", "En développement"],
  ["Bibliothèque centralisée d'organisation", "Non", "Non", "Non", "En développement"],
  ["Calendrier centralisé d'organisation", "Non", "Non", "Non", "En développement"],
];

const faq = [
  {
    q: "Comment fonctionnent les quotas ?",
    a: "Chaque mois, votre offre crédite un nombre fixe de générations texte et image. Une génération réelle réussie consomme 1 crédit du type concerné. Un échec fournisseur ne débite pas. Le mode démo (Paramètres) renvoie des textes d'exemple sans OpenAI et sans consommation de crédits texte. Les visuels et affiches restent hors démo.",
  },
  {
    q: "Quand mon abonnement est-il activé ?",
    a: "Après confirmation du paiement Stripe (webhook). Revenir sur le site sans payer ne change pas l'offre.",
  },
  {
    q: "Que se passe-t-il si un paiement est refusé ?",
    a: "Votre offre payante reste active pendant une grâce de 7 jours. Régularisez via le portail client pour conserver vos avantages. Passé ce délai, l'accès repasse en Free.",
  },
  {
    q: "Puis-je annuler ou changer d'offre ?",
    a: "Oui, via le portail client Stripe (carte, factures, annulation). Les Price ID Stripe existants ne sont pas modifiés dans Commercia AI.",
  },
  {
    q: "Les vidéos et Shopify sont-ils inclus ?",
    a: "Les quotas vidéo Pro/Business sont réservés. La génération vidéo et la connexion Shopify s'activeront lorsque le fournisseur ou l'application officielle sera configuré. Aucune vidéo n'est générée aujourd'hui.",
  },
];

export default function TarifsPage() {
  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <main id="contenu-principal" tabIndex={-1} className="mx-auto max-w-7xl px-5 py-16 outline-none">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Abonnements</p>
        <h1 className="page-title mt-3 max-w-3xl font-display tracking-tight">
          Des offres claires pour piloter votre marketing.
        </h1>
        <p className="mt-4 max-w-2xl text-muted">
          Free pour découvrir. Premium pour Design Studio, PLV Studio et Campaign Studio. Pro pour le
          calendrier et les storyboards. Business affiche les quotas les plus élevés. Le pilotage
          multi-établissements, l&apos;équipe et les campagnes partagées restent en développement.
          Prix et quotas inchangés, alignés sur le serveur.
        </p>
        <Suspense fallback={null}>
          <BillingReturnNotice kind="cancel" />
        </Suspense>
        <div className="mt-10">
          <Suspense fallback={<PricingGrid checkoutPending />}>
            <TarifsPricing />
          </Suspense>
        </div>

        <section className="mt-14">
          <h2 className="font-display text-3xl tracking-tight">Comparatif détaillé</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Quotas identiques à ceux appliqués par l&apos;API et Supabase. « En développement » =
            prévu dans l&apos;offre, pas encore opérationnel. « Indisponible » = aucun rendu ni
            connexion réelle aujourd&apos;hui.
          </p>
          <div className="mt-6 overflow-x-auto rounded-3xl border border-line bg-card">
            <table className="w-full min-w-[860px] text-left text-sm">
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
                {comparisonRows.map((row) => (
                  <tr key={row[0]} className="border-t border-line">
                    {row.map((cell, index) => (
                      <td
                        key={`${row[0]}-${index}`}
                        className={`px-5 py-3 ${index === 2 ? "bg-accent-soft/40 font-medium text-ink" : ""}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <Suspense fallback={<TarifsNotesFallback />}>
          <TarifsNotes />
        </Suspense>
      </main>
      <MarketingFooter />
    </div>
  );
}

async function TarifsPricing() {
  await io();
  return <PricingGrid previewBeta={isPreviewAiSpendLocked()} />;
}

function TarifsNotesFallback() {
  return (
    <>
      <section className="mt-14 grid gap-6 lg:grid-cols-2">
        <article className="surface-card p-6 md:p-8">
          <h2 className="font-display text-2xl">Avantages concrets</h2>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-muted">
            <li>Contenus adaptés aux commerces de proximité, pas du marketing générique.</li>
            <li>Visuels et PLV avec quotas image séparés du texte.</li>
            <li>Les quotas de chaque formule restent affichés.</li>
          </ul>
        </article>
        <article className="surface-card p-6 md:p-8">
          <h2 className="font-display text-2xl">Gérer votre abonnement</h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            Consultez les formules Free, Premium, Pro et Business. Vidéo, Shopify et le Business
            Center restent indisponibles ou en développement.
          </p>
        </article>
      </section>
      <section className="mt-14">
        <h2 className="font-display text-3xl tracking-tight">FAQ</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {[
            {
              q: "Comment fonctionnent les quotas ?",
              a: "Les quotas de chaque formule restent affichés. Un échec fournisseur ne débite pas de crédit.",
            },
            {
              q: "Les vidéos et Shopify sont-ils inclus ?",
              a: "Non. Ils restent indisponibles. Aucune vidéo n'est générée et aucune boutique Shopify n'est connectée.",
            },
          ].map((item) => (
            <article key={item.q} className="rounded-3xl border border-line bg-card/80 p-5">
              <h3 className="font-semibold text-ink">{item.q}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{item.a}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

async function TarifsNotes() {
  await io();
  const previewBeta = isPreviewAiSpendLocked();
  const faqItems = previewBeta
    ? [
        {
          q: "Comment fonctionnent les quotas ?",
          a: "Les quotas de chaque formule restent affichés. Sur cette bêta Preview, les générations sont des simulations : aucun crédit n'est débité.",
        },
        {
          q: "Faut-il payer pour tester ?",
          a: "Non. Aucun paiement n'est demandé sur la bêta Preview. Les offres payantes restent visibles pour comprendre Free, Premium, Pro et Business.",
        },
        {
          q: "Les vidéos et Shopify sont-ils inclus ?",
          a: "Non. Ils restent indisponibles. Aucune vidéo n'est générée et aucune boutique Shopify n'est connectée. Les autres générations Preview restent des simulations.",
        },
      ]
    : faq;
  return (
    <>
      <section className="mt-14 grid gap-6 lg:grid-cols-2">
        <article className="surface-card p-6 md:p-8">
          <h2 className="font-display text-2xl">Avantages concrets</h2>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-muted">
            <li>Contenus adaptés aux commerces de proximité, pas du marketing générique.</li>
            <li>Visuels et PLV avec quotas image séparés du texte.</li>
            <li>
              {previewBeta
                ? "Aucun paiement n'est demandé pendant la bêta Preview."
                : "Paiement Stripe sécurisé · portail client pour factures et carte."}
            </li>
            <li>
              {previewBeta
                ? "Les quotas de chaque formule restent affichés, même sans souscription."
                : "Grâce de 7 jours en cas de paiement refusé, puis retour Free automatique."}
            </li>
          </ul>
        </article>
        <article className="surface-card p-6 md:p-8">
          <h2 className="font-display text-2xl">Gérer votre abonnement</h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            {previewBeta
              ? "Cette bêta Preview ne demande aucun paiement et n'ouvre pas de portail de facturation."
              : "Après souscription, ouvrez le portail Stripe depuis le tableau de bord ou Paramètres pour mettre à jour la carte, télécharger une facture ou annuler. Les changements d'offre ne contournent jamais les quotas déjà consommés du mois."}
          </p>
        </article>
      </section>

      <section className="mt-14">
        <h2 className="font-display text-3xl tracking-tight">FAQ</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {faqItems.map((item) => (
            <article key={item.q} className="rounded-3xl border border-line bg-card/80 p-5">
              <h3 className="font-semibold text-ink">{item.q}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{item.a}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
