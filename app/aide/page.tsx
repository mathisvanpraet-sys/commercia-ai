import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";

export const metadata: Metadata = {
  title: "Aide et guide d'utilisation",
  description:
    "Guide Commercia AI pour commerçants : première création, studios, quotas, abonnement, retours.",
};

export default function AidePage() {
  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <Suspense
        fallback={
          <main id="contenu-principal" tabIndex={-1} className="mx-auto max-w-3xl px-5 py-16 outline-none">
            <p className="text-sm text-muted">Chargement du guide…</p>
          </main>
        }
      >
        <AideBody />
      </Suspense>
      <MarketingFooter />
    </div>
  );
}

async function AideBody() {
  await io();
  const previewBeta = isPreviewAiSpendLocked();
  const steps = [
    {
      title: "1. Créez votre espace",
      text: "Inscrivez-vous, confirmez l'e-mail reçu, puis connectez-vous. L'offre Free démarre avec 5 textes par mois.",
    },
    {
      title: "2. Indiquez votre commerce",
      text: "Dans Paramètres, renseignez le nom de la boutique. Les studios le reprennent pour des créations plus concrètes.",
    },
    {
      title: previewBeta ? "3. Essayez les simulations Preview" : "3. Essayez en démo, puis passez en réel",
      text: previewBeta
        ? "Sur cette bêta Preview, les textes, visuels et affiches sont des simulations. Aucun appel IA réel n'est effectué et aucun crédit n'est débité."
        : "Le mode démo prépare des textes d'exemple sans consommer vos crédits texte. Les visuels et affiches restent des générations image : ils consomment un crédit image en cas de succès, même si le mode démo est actif.",
    },
    {
      title: "4. Relisez, copiez, publiez vous-même",
      text: "Commercia AI ne publie pas automatiquement sur Instagram, Facebook ou Shopify. Vous gardez le contrôle du message final.",
    },
  ];

  const faq = [
    {
      q: "Où voir mes crédits restants ?",
      a: previewBeta
        ? "Dans le menu de gauche : textes du mois, images, et le statut des vidéos. Sur Preview, ces compteurs restent affichés mais les simulations ne les débitent pas."
        : "Dans le menu de gauche : textes du mois, images, et le statut des vidéos. Paramètres affiche aussi l'offre et les quotas texte et image.",
    },
    {
      q: "Pourquoi un visuel demande Premium ?",
      a: previewBeta
        ? "L'offre Free permet de découvrir Social Studio et les textes d'accompagnement. Design Studio, PLV Studio et les avis clients commencent à Premium. Sur Preview, ces outils restent des simulations."
        : "L'offre Free permet de découvrir Social Studio et les textes d'accompagnement. Design Studio, PLV Studio et les avis clients commencent à Premium. Aucune génération image n'est facturée si le fournisseur échoue.",
    },
    {
      q: "Le mode démo fonctionne-t-il pour les images ?",
      a: previewBeta
        ? "Sur Preview, les visuels et affiches Premium sont aussi des simulations. Aucun fournisseur d'images n'est appelé et aucun crédit image n'est débité."
        : "Non. La démo concerne les outils texte. Un visuel ou une affiche appelle toujours le fournisseur d'images et débite un crédit image en cas de succès.",
    },
    {
      q: "Les vidéos IA et Shopify sont-ils disponibles ?",
      a: previewBeta
        ? "Pas encore. Ils restent marqués Indisponible. Aucune vidéo n'est générée et aucune boutique Shopify n'est connectée. Sur Preview, les autres générations sont des simulations, sans crédit débité."
        : "Pas encore. Ils restent marqués Indisponible. Aucune vidéo n'est générée et aucune connexion Shopify n'est ouverte. Aucune génération vidéo n'est facturée.",
    },
    {
      q: "Le Business Center est-il opérationnel ?",
      a: "Pas encore. Les quotas Business sont affichés, mais établissements, équipe, campagnes partagées, bibliothèque et calendrier centralisés restent en développement.",
    },
    {
      q: "Comment changer d'offre ou annuler ?",
      a: previewBeta
        ? "Cette bêta Preview ne demande aucun paiement. Lisez Tarifs pour comprendre Free, Premium, Pro et Business, sans souscrire."
        : "Depuis Tarifs pour souscrire (Stripe). Depuis Paramètres, « Gérer le paiement » ouvre le portail client pour changer d'offre, mettre à jour la carte ou annuler.",
    },
    {
      q: "Comment envoyer un retour ?",
      a: "Connectez-vous puis ouvrez Vos retours. Le message est lié à votre compte. Aucun e-mail n'est envoyé : l'équipe relit les retours dans l'outil interne.",
    },
  ];

  return (
      <main id="contenu-principal" tabIndex={-1} className="mx-auto max-w-3xl px-5 py-16 outline-none">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-turquoise">Guide commerçant</p>
        <h1 className="page-title mt-2 font-display tracking-tight">Utiliser Commercia AI sans se perdre</h1>
        <p className="mt-4 text-sm leading-7 text-muted">
          Ce guide décrit le parcours réel du produit. Les pages légales restent des brouillons tant
          que l&apos;identité de l&apos;éditeur n&apos;est pas validée.
        </p>

        <ol className="mt-10 space-y-4">
          {steps.map((step) => (
            <li key={step.title} className="rounded-3xl border border-line bg-card p-5">
              <h2 className="font-display text-2xl tracking-tight">{step.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{step.text}</p>
            </li>
          ))}
        </ol>

        <section className="mt-12">
          <h2 className="font-display text-3xl tracking-tight">Questions fréquentes</h2>
          <div className="mt-6 divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-card">
            {faq.map((item) => (
              <details key={item.q} className="group px-5 py-4">
                <summary className="cursor-pointer list-none font-medium marker:content-none">
                  <span className="flex items-center justify-between gap-4">
                    {item.q}
                    <span className="text-accent transition group-open:rotate-45">+</span>
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-6 text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/inscription" className="btn-primary">
            Créer un compte
          </Link>
          <Link href="/tarifs" className="btn-secondary">
            Voir les offres
          </Link>
          <Link href="/guide" className="btn-secondary">
            Guide testeurs
          </Link>
          <Link href="/contact" className="btn-secondary">
            Contact
          </Link>
          <Link href="/dashboard" className="btn-secondary">
            Tableau de bord
          </Link>
        </div>
      </main>
  );
}
