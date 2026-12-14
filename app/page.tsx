import Link from "next/link";
import { CommerceHeroArt } from "@/components/commerce-hero-art";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingGrid } from "@/components/pricing-grid";
import { ToolIcon } from "@/components/tool-icon";
import { listedTools, minPlanLabel } from "@/lib/catalog";

const benefits = [
  {
    title: "Un ton qui vous ressemble",
    text: "Chaque texte part de votre commerce, de votre offre et du canal où vous publiez.",
    icon: "01",
  },
  {
    title: "Fini la page blanche",
    text: "Vous obtenez une base propre, à relire et à publier, plutôt qu'une liste d'idées vagues.",
    icon: "02",
  },
  {
    title: "Texte, visuels et PLV",
    text: "Publications, fiches, promotions, visuels IA, affiches et calendrier dans le même espace.",
    icon: "03",
  },
  {
    title: "Une offre qui grandit",
    text: "Commencez gratuitement, puis ouvrez Premium ou Pro quand le rythme s'installe.",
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
    channel: "Facebook",
    title: "Ouverture exceptionnelle",
    body: "Dimanche, la boutique reste ouverte jusqu'à 17 h. Café offert aux premiers visiteurs.",
  },
  {
    channel: "Promotion",
    title: "Offre de la semaine",
    body: "Le 2e café offert chaque matin jusqu'à vendredi. Une pause simple, près de chez vous.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <main>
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
                Commercia AI aide les commerces indépendants à préparer publications, descriptions,
                promotions, visuels et affiches — sans jargon d&apos;agence, avec des quotas clairs.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/inscription" className="btn-primary">
                  Créer un compte gratuit
                </Link>
                <Link href="/tarifs" className="btn-secondary">
                  Voir les abonnements
                </Link>
              </div>
              <p className="mt-5 text-sm text-muted">5 textes offerts · sans carte pour démarrer</p>
            </div>
            <CommerceHeroArt />
          </div>
        </section>

        <section id="demo" className="border-y border-line bg-white/55">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Démonstration</p>
              <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
                Voyez le type de textes que vos clients liront.
              </h2>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {demos.map((demo, index) => (
                <article
                  key={demo.title}
                  className="rise surface-card p-6 transition duration-300 hover:-translate-y-1"
                  style={{ animationDelay: `${index * 80}ms` }}
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                    {demo.channel}
                  </p>
                  <h3 className="mt-3 font-display text-2xl">{demo.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-muted">{demo.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="avantages" className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Avantages</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
              Conçu pour les commerçants, pas pour les agences.
            </h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {benefits.map((benefit, index) => (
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
        </section>

        <section id="fonctionnalites" className="border-y border-line bg-white/45">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Fonctionnalités</p>
              <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
                Tous les outils, une seule façon de travailler.
              </h2>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              {listedTools().map((tool) => (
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
                      Ouvrir l&apos;outil →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section id="fonctionnement" className="mx-auto max-w-6xl px-5 py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Fonctionnement</p>
          <h2 className="mt-3 font-display text-4xl tracking-tight">Trois étapes, puis vous publiez.</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ["1", "Vous décrivez", "Le commerce, le produit et le canal. Rien de plus."],
              ["2", "Commercia prépare", "Un texte d'exemple en démo, ou une rédaction réelle quand l'API est disponible."],
              ["3", "Vous gardez", "Copiez le résultat. Il reste dans votre historique, associé à votre compte."],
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
        </section>

        <section id="questions" className="mx-auto max-w-6xl px-5 pb-8">
          <h2 className="font-display text-4xl tracking-tight">Questions fréquentes</h2>
          <div className="mt-8 divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-card shadow-[var(--shadow)]">
            {[
              [
                "À qui s'adresse Commercia ?",
                "Aux commerces indépendants qui veulent préparer posts, fiches, promotions, visuels et PLV sans y passer la soirée.",
              ],
              [
                "Le mode démo est-il une vraie génération ?",
                "Non. Ce sont des exemples rédigés à l'avance, signalés comme tels. Ils n'appellent pas OpenAI. Le mode réel utilise l'API configurée sur le serveur.",
              ],
              [
                "Comment fonctionne l'abonnement ?",
                "Free pour essayer. Premium, Pro et Business se paient via Stripe Checkout. L'offre se met à jour après confirmation du paiement. Vous gérez carte et factures dans le portail client.",
              ],
              [
                "Où sont enregistrées mes créations ?",
                "Sur le serveur, liées à votre compte authentifié (Supabase). Les favoris locaux restent sur cet appareil.",
              ],
              [
                "Vidéos et Shopify sont-ils disponibles ?",
                "Pas encore. Les quotas vidéo sont réservés sur Pro/Business ; la génération et la connexion Shopify s'activeront avec les fournisseurs officiels — aucun rendu fictif.",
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
              Free pour commencer, Premium et Pro pour publier plus, Business pour un volume de réseau.
            </p>
          </div>
          <PricingGrid />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-accent via-accent-deep to-[#0a3f3b] px-8 py-12 text-white shadow-[0_30px_80px_rgba(15,118,110,0.28)] md:px-12">
            <div className="absolute inset-0 opacity-30" />
            <h2 className="max-w-xl font-display text-4xl leading-tight md:text-5xl">
              Ouvrez votre espace et rédigez votre première publication.
            </h2>
            <p className="mt-4 max-w-lg text-white/75">
              Rejoignez Commercia AI et passez de l&apos;idée au post en quelques minutes.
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
      <MarketingFooter />
    </div>
  );
}
