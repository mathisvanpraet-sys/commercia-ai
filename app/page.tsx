import Link from "next/link";
import { CommerceHeroArt } from "@/components/commerce-hero-art";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";
import { MarketingHeroCtas } from "@/components/marketing-hero-ctas";
import { PricingGrid } from "@/components/pricing-grid";
import { ToolIcon } from "@/components/tool-icon";
import { Suspense } from "react";
import { io } from "next/cache";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";
import { isToolOperational } from "@/lib/billing/plan-access";
import { listedTools, minPlanLabel } from "@/lib/catalog";

const problems = [
  {
    title: "La page blanche chaque semaine",
    text: "Savoir qu'il faut publier, sans savoir quoi écrire ni dans quel ton.",
  },
  {
    title: "Des visuels trop génériques",
    text: "Des images qui ne ressemblent pas à votre boutique, ou des textes illisibles générés dans l'image.",
  },
  {
    title: "Des outils dispersés",
    text: "Un outil pour Instagram, un autre pour les affiches, un tableur pour le planning — rien n'est relié.",
  },
];

const solutions = [
  {
    title: "Des textes prêts à coller",
    text: "Publications, descriptions et promotions rédigés à partir de votre commerce et de votre offre.",
  },
  {
    title: "Visuels + texte exact",
    text: "L'image est générée, puis le prix et le slogan sont ajoutés ensuite pour rester exacts.",
  },
  {
    title: "Un espace unique",
    text: "Historique, quotas, abonnement et outils au même endroit — sans fausse statistique ni faux témoignage.",
  },
];

const benefits = [
  {
    title: "Pensé commerces indépendants",
    text: "Vocabulaire local, canaux réels, pas de jargon d'agence.",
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
    channel: "Instagram",
    title: "Nouveautés en vitrine",
    body: "La laine de la saison est arrivée. Coupes nettes, matières douces — venez essayer ce week-end.",
  },
  {
    channel: "Visuel + overlay",
    title: "Prix exact garanti",
    body: "L'image met en scène le produit ; le prix « 19,90 € » et le badge « -20 % » sont ajoutés ensuite, sans faute d'écriture IA.",
  },
  {
    channel: "Avis clients",
    title: "Trois réponses distinctes",
    body: "Professionnelle, chaleureuse et concise — sans inventer de remboursement ni d'excuse non justifiée.",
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
  const featuredTools = listedTools().filter((tool) => isToolOperational(tool.slug));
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
        item.title === "Prix exact garanti"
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
            <div className="absolute bottom-0 right-[-5%] h-80 w-80 rounded-full bg-warm/15 blur-3xl" />
          </div>
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[1.05fr_0.95fr] md:py-24">
            <div className="rise">
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                Pour les commerces indépendants
              </p>
              <h1 className="mt-5 font-display text-[2.35rem] leading-[1.05] tracking-tight text-ink sm:text-5xl md:text-6xl lg:text-7xl">
                Le marketing de votre boutique,
                <span className="bg-gradient-to-r from-accent to-warm bg-clip-text text-transparent">
                  {" "}
                  enfin simple.
                </span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
                Pour une boulangerie, un restaurant, un salon, un magasin ou un commerce alimentaire :
                préparez publications, descriptions et promotions sans y passer la soirée.
              </p>
              <MarketingHeroCtas />
            </div>
            <CommerceHeroArt />
          </div>
        </section>

        <section className="border-y border-line bg-white/40">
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
              Des contenus concrets, pas des promesses vagues.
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

        <section id="avantages" className="border-y border-line bg-white/45">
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
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-accent-soft text-sm font-bold text-accent-deep">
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
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Fonctionnalités</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
              Les outils opérationnels aujourd&apos;hui
            </h2>
            <p className="mt-3 text-sm text-muted">
              Vidéos IA et Shopify restent indisponibles pour le moment. Aucun rendu fictif n&apos;est proposé.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {featuredTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/outils/${tool.slug}`}
                className="group surface-card surface-card-hover flex gap-4 p-6"
              >
                <ToolIcon slug={tool.slug} />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-warm">
                    {minPlanLabel(tool.minPlan, "marketing")}
                  </p>
                  <h3 className="mt-2 font-display text-2xl">{tool.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{tool.summary}</p>
                  <span className="mt-4 inline-block text-sm font-semibold text-accent transition group-hover:translate-x-1">
                    Découvrir →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section id="fonctionnement" className="border-y border-line bg-white/40">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Fonctionnement</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight">Trois étapes, puis vous publiez.</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {[
                ["1", "Vous décrivez", "Le commerce, le produit et le canal. Rien de plus."],
                [
                  "2",
                  "Commercia prépare",
                  previewBeta
                    ? "Sur cette bêta Preview, textes, visuels et affiches sont des simulations. Aucun appel IA réel."
                    : "Textes en démo ou en mode réel. Visuels et affiches : générations image Premium.",
                ],
                ["3", "Vous gardez le contrôle", "Copiez, téléchargez, composez le texte exact. Historique lié à votre compte."],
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
                "Aux commerces indépendants qui veulent préparer posts, fiches, promotions, visuels et PLV sans y passer la soirée.",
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
                  : "Free pour essayer. Premium, Pro et Business se paient via Stripe Checkout. L'offre se met à jour après confirmation du paiement.",
              ],
              [
                "Les prix dans les images sont-ils fiables ?",
                previewBeta
                  ? "Sur Preview, les visuels sont des simulations. En production, les prix passent par la composition hybride : le modèle génère la photo, Commercia superpose le prix et le slogan exacts."
                  : "Oui lorsqu'ils passent par la composition hybride : le modèle génère la photo, Commercia superpose le prix et le slogan exacts.",
              ],
              [
                "Vidéos et Shopify sont-ils disponibles ?",
                "Pas encore. Aucun rendu fictif. Activation dès que le fournisseur ou l'application officielle est configuré.",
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
              Free pour commencer, Premium pour les visuels et avis, Pro pour le calendrier, Business pour le volume.
            </p>
          </div>
          <PricingGrid previewBeta={previewBeta} />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-accent via-accent-deep to-[#0a3f3b] px-8 py-12 text-white shadow-[0_30px_80px_rgba(15,118,110,0.28)] md:px-12">
            <h2 className="max-w-xl font-display text-4xl leading-tight md:text-5xl">
              Ouvrez votre espace et créez votre première publication.
            </h2>
            <p className="mt-4 max-w-lg text-white/75">
              Rejoignez Commercia AI — du brief au post, avec des quotas que vous comprenez.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/inscription"
                className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-accent-deep transition hover:bg-sand"
              >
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
