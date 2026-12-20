import Link from "next/link";
import { CommerceHeroArt } from "@/components/commerce-hero-art";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";
import { MarketingHeroCtas } from "@/components/marketing-hero-ctas";
import { PricingGrid } from "@/components/pricing-grid";
import { Suspense } from "react";
import { io } from "next/cache";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";
import { minPlanLabel } from "@/lib/catalog";
import { STUDIOS } from "@/lib/studios";

const problems = [
  {
    title: "Une communication éclatée",
    text: "Visuels, affiches, publications et planning vivent dans des outils séparés, sans brief commun.",
  },
  {
    title: "Des visuels trop génériques",
    text: "Des images qui ne ressemblent pas à votre boutique, ou des prix illisibles dans l'image.",
  },
  {
    title: "Pas de vue d'ensemble",
    text: "Difficile de savoir ce qui a été créé, ce qui reste à préparer, et ce qui est encore indisponible.",
  },
];

const solutions = [
  {
    title: "Des studios visuels",
    text: "Design, PLV, réseaux et campagnes dans un même espace, organisé pour un commerce.",
  },
  {
    title: "Visuels + texte exact",
    text: "L'image est générée, puis le prix et le slogan sont ajoutés ensuite pour rester exacts.",
  },
  {
    title: "Une bibliothèque unique",
    text: "Créations, quotas et historique au même endroit — sans fausse statistique ni faux témoignage.",
  },
];

const benefits = [
  {
    title: "Pensé commerces indépendants",
    text: "Vocabulaire local, supports réels, pas de jargon d'agence.",
    icon: "01",
  },
  {
    title: "Quotas lisibles",
    text: "Texte, images et vidéos séparés. Un échec fournisseur ne consomme pas de crédit.",
    icon: "02",
  },
  {
    title: "Paiement Stripe sécurisé",
    text: "Checkout et portail client. Grâce de 7 jours si un paiement est refusé.",
    icon: "03",
  },
  {
    title: "Contrôle humain",
    text: "Vous relisez, copiez, téléchargez. Aucune publication automatique sur les réseaux.",
    icon: "04",
  },
];

const demos = [
  {
    channel: "Design Studio",
    title: "Visuel de vitrine",
    body: "Le produit est mis en scène, puis le prix exact et le badge promo sont composés ensuite.",
  },
  {
    channel: "PLV Studio",
    title: "Affiche de rayon",
    body: "Support imprimable, format A3, prix lisible. Aperçu avant téléchargement.",
  },
  {
    channel: "Campaign Studio",
    title: "Un brief, plusieurs supports",
    body: "Commerce, produit et objectif relient visuel, affiche, texte d'accompagnement et planning.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <Suspense
        fallback={
          <main id="contenu-principal" tabIndex={-1} className="outline-none">
            <p className="px-5 py-16 text-sm text-muted">Chargement de l&apos;accueil…</p>
          </main>
        }
      >
        <HomeBody />
      </Suspense>
      <MarketingFooter />
    </div>
  );
}

async function HomeBody() {
  await io();
  const previewBeta = isPreviewAiSpendLocked();
  const solutionItems = previewBeta
    ? solutions.map((item) =>
        item.title === "Visuels + texte exact"
          ? {
              ...item,
              text: "Sur Preview, les visuels sont des simulations. Le prix et le slogan restent composés ensuite pour rester exacts.",
            }
          : item,
      )
    : solutions;
  const benefitItems = previewBeta
    ? benefits.map((item) =>
        item.title === "Paiement Stripe sécurisé"
          ? {
              ...item,
              title: "Formules lisibles",
              text: "Aucun paiement n'est demandé pendant cette bêta Preview.",
            }
          : item,
      )
    : benefits;
  const demoItems = previewBeta
    ? demos.map((item) =>
        item.title === "Visuel de vitrine"
          ? {
              ...item,
              body: "Illustration du principe : le prix et le badge sont composés ensuite. Sur Preview, aucun visuel réel n'est généré.",
            }
          : item,
      )
    : demos;

  return (
      <main id="contenu-principal" tabIndex={-1} className="outline-none">
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-[-10%] top-10 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
            <div className="absolute bottom-0 right-[-5%] h-80 w-80 rounded-full bg-accent-deep/20 blur-3xl" />
          </div>
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[1.05fr_0.95fr] md:py-24">
            <div className="rise">
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-electric">
                Marketing intelligent pour commerces
              </p>
              <h1 className="mt-5 font-display text-[2.35rem] leading-[1.05] tracking-tight text-ink sm:text-5xl md:text-6xl lg:text-7xl">
                Toute la puissance du marketing de votre commerce
                <span className="bg-gradient-to-r from-electric via-accent to-violet bg-clip-text text-transparent">
                  {" "}
                  dans une seule plateforme.
                </span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
                Commercia AI aide une boulangerie, un restaurant, un salon ou un magasin à créer,
                organiser et suivre sa communication visuelle depuis un seul endroit.
              </p>
              <MarketingHeroCtas />
            </div>
            <CommerceHeroArt />
          </div>
        </section>

        <section className="border-y border-line bg-white/5">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Le problème</p>
              <h2 className="mt-3 font-display text-4xl tracking-tight">Ce qui freine les commerçants</h2>
              <ul className="mt-8 space-y-4">
                {problems.map((item) => (
                  <li key={item.title} className="rounded-2xl border border-line bg-card/80 p-5">
                    <h3 className="font-semibold text-ink">{item.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted">{item.text}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-turquoise">La solution</p>
              <h2 className="mt-3 font-display text-4xl tracking-tight">Ce que Commercia AI change</h2>
              <ul className="mt-8 space-y-4">
                {solutionItems.map((item) => (
                  <li key={item.title} className="rounded-2xl border border-line bg-card/80 p-5">
                    <h3 className="font-semibold text-ink">{item.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted">{item.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="demo" className="mx-auto max-w-6xl px-5 py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Exemples</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
              Des créations concrètes, pas des promesses vagues.
            </h2>
            <p className="mt-3 text-sm text-muted">
              Illustrations rédigées pour montrer le ton du produit — ce ne sont pas des avis clients ni des
              statistiques inventées.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {demoItems.map((demo, index) => (
              <article
                key={demo.title}
                className="rise surface-card p-6 transition duration-300 hover:-translate-y-1"
                style={{ animationDelay: `${index * 80}ms` }}
              >
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{demo.channel}</p>
                <h3 className="mt-3 font-display text-2xl">{demo.title}</h3>
                <p className="mt-3 text-sm leading-7 text-muted">{demo.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="avantages" className="border-y border-line bg-white/5">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Avantages</p>
              <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
                Conçu pour les commerçants, pas pour les agences.
              </h2>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {benefitItems.map((benefit, index) => (
                <article
                  key={benefit.title}
                  className="rise surface-card p-6"
                  style={{ animationDelay: `${index * 70}ms` }}
                >
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-accent-soft text-sm font-bold text-electric">
                    {benefit.icon}
                  </span>
                  <h3 className="mt-4 font-display text-2xl leading-tight">{benefit.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-muted">{benefit.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="fonctionnalites" className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Studios</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
              Une plateforme visuelle, organisée par métier
            </h2>
            <p className="mt-3 text-sm text-muted">
              Les textes restent des éléments d&apos;accompagnement. Vidéos IA et Shopify restent
              indisponibles : aucune vidéo n&apos;est générée et aucune boutique n&apos;est connectée.
              {previewBeta
                ? " Sur Preview, les textes, visuels et affiches sont des simulations."
                : ""}
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {STUDIOS.map((studio) => (
              <Link
                key={studio.id}
                href={studio.href}
                className="group surface-card surface-card-hover flex gap-4 p-6"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-electric via-accent to-accent-deep text-xs font-bold text-white">
                  {studio.menu.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-warm">
                    {studio.availability === "partial"
                      ? `${minPlanLabel(studio.minPlan, "marketing")} · partiel`
                      : minPlanLabel(studio.minPlan, "marketing")}
                  </p>
                  <h3 className="mt-2 font-display text-2xl">{studio.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{studio.summary}</p>
                  <span className="mt-4 inline-block text-sm font-semibold text-accent transition group-hover:translate-x-1">
                    Découvrir →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section id="fonctionnement" className="border-y border-line bg-white/5">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Fonctionnement</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight">Trois étapes, puis vous publiez.</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {[
                ["1", "Vous décrivez", "Le commerce, le produit et l'objectif. Rien de plus."],
                [
                  "2",
                  "Commercia prépare",
                  previewBeta
                    ? "Sur cette bêta Preview, textes, visuels et affiches sont des simulations. Aucun appel IA réel."
                    : "Visuels, affiches et textes d'accompagnement selon votre offre. Les storyboards ne sont pas des vidéos.",
                ],
                ["3", "Vous gardez le contrôle", "Copiez, téléchargez, composez le texte exact. L'historique bibliothèque n'apparaît que si l'enregistrement serveur réussit."],
              ].map(([step, title, text], index) => (
                <li
                  key={step}
                  className="rise surface-card p-6"
                  style={{ animationDelay: `${index * 80}ms` }}
                >
                  <p className="font-display text-4xl text-accent">{step}</p>
                  <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="questions" className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-display text-4xl tracking-tight">Questions fréquentes</h2>
          <div className="mt-8 divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-card shadow-[var(--shadow)]">
            {[
              [
                "À qui s'adresse Commercia ?",
                "Aux commerces indépendants qui veulent créer visuels, affiches, publications et plannings depuis un seul espace.",
              ],
              [
                "Le mode démo est-il une vraie génération ?",
                previewBeta
                  ? "Sur Preview, toutes les générations sont des simulations : aucun appel IA réel et aucun crédit débité, y compris pour les visuels et affiches."
                  : "Non. La démo concerne les textes : ce sont des exemples préparés, OpenAI n'est pas appelé et vos crédits texte ne sont pas consommés. Les visuels et affiches restent des générations image et débitent un crédit image en cas de succès. Le mode réel texte utilise l'API configurée (1 crédit par génération réussie).",
              ],
              [
                "Comment fonctionne l'abonnement ?",
                previewBeta
                  ? "Les quatre formules restent lisibles. Cette bêta Preview ne demande aucun paiement."
                  : "Free pour découvrir. Premium, Pro et Business se paient via Stripe Checkout. L'offre se met à jour après confirmation du paiement.",
              ],
              [
                "Les prix dans les images sont-ils fiables ?",
                previewBeta
                  ? "Sur Preview, les visuels sont des simulations. En production, les prix passent par la composition hybride : le modèle génère la photo, Commercia superpose le prix et le slogan exacts."
                  : "Oui lorsqu'ils passent par la composition hybride : le modèle génère la photo, Commercia superpose le prix et le slogan exacts.",
              ],
              [
                "Vidéos et Shopify sont-ils disponibles ?",
                previewBeta
                  ? "Pas encore. Video Studio prépare un storyboard, pas une vidéo générée. Sur Preview, les autres générations restent des simulations. Activation dès que le fournisseur ou l'application officielle est configuré."
                  : "Pas encore. Video Studio prépare un storyboard, pas une vidéo générée. Activation dès que le fournisseur ou l'application officielle est configuré.",
              ],
            ].map(([question, answer]) => (
              <details key={question} className="group px-6 py-4">
                <summary className="cursor-pointer list-none font-medium marker:content-none">
                  <span className="flex items-center justify-between gap-4">
                    {question}
                    <span className="text-accent transition group-open:rotate-45">+</span>
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-6 text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="abonnements" className="mx-auto max-w-7xl px-5 py-20">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Abonnements</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
              Quatre offres, des limites lisibles.
            </h2>
            <p className="mt-4 text-muted">
              Free pour découvrir, Premium pour la création visuelle et les campagnes, Pro pour le
              calendrier, Business pour les quotas les plus élevés. Le pilotage multi-établissements
              reste en développement.
            </p>
          </div>
          <PricingGrid previewBeta={previewBeta} />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-accent via-accent-deep to-[#1e1b4b] px-8 py-12 text-white shadow-[0_30px_80px_rgba(59,130,246,0.28)] md:px-12">
            <h2 className="max-w-xl font-display text-4xl leading-tight md:text-5xl">
              Ouvrez votre espace et préparez votre première création.
            </h2>
            <p className="mt-4 max-w-lg text-white/75">
              Rejoignez Commercia AI — du studio à la bibliothèque, avec des quotas que vous comprenez.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/inscription" className="btn-primary">
                S&apos;inscrire gratuitement
              </Link>
              <Link
                href="/connexion"
                className="rounded-full border border-white/30 px-6 py-3 text-sm font-semibold transition hover:bg-white/10"
              >
                Se connecter
              </Link>
            </div>
          </div>
        </section>
      </main>
  );
}
