import Link from "next/link";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingGrid } from "@/components/pricing-grid";
import { listedTools } from "@/lib/catalog";

const benefits = [
  {
    title: "Un ton qui vous ressemble",
    text: "Chaque texte part de votre commerce, de votre offre et du canal où vous publiez.",
  },
  {
    title: "Moins de temps devant la page blanche",
    text: "Vous obtenez une base propre, à relire et à publier, plutôt qu'une liste d'idées vagues.",
  },
  {
    title: "Tout votre contenu au même endroit",
    text: "Publications, fiches, promotions, vidéos et calendrier partagent le même espace.",
  },
  {
    title: "Une offre qui grandit avec vous",
    text: "Commencez gratuitement, puis ouvrez les outils avancés quand le rythme s'installe.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[1.1fr_0.9fr] md:py-24">
          <div className="rise">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-gold">
              Pour les commerces indépendants
            </p>
            <h1 className="mt-4 font-display text-5xl leading-[1.05] tracking-tight md:text-6xl">
              Le contenu de votre commerce, rédigé avec soin.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
              Commercia AI prépare vos publications, descriptions, promotions et idées de vidéos.
              Une interface claire, pensée pour publier sans y passer la soirée.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/inscription"
                className="rounded-full bg-pine px-6 py-3 text-sm font-semibold text-white transition hover:bg-pine-deep"
              >
                Créer un compte
              </Link>
              <Link
                href="/connexion"
                className="rounded-full border border-line bg-card px-6 py-3 text-sm font-semibold transition hover:bg-sand"
              >
                Se connecter
              </Link>
            </div>
          </div>

          <aside className="float-soft rounded-3xl border border-line bg-card p-6 shadow-[0_30px_70px_rgba(26,24,20,0.06)] md:p-8">
            <div className="flex items-center justify-between text-xs uppercase tracking-[0.16em] text-muted">
              <span>Aperçu</span>
              <span>Instagram</span>
            </div>
            <p className="mt-6 font-display text-3xl leading-tight">
              La laine de la saison est arrivée en boutique.
            </p>
            <p className="mt-4 text-sm leading-7 text-muted">
              Manteaux coupés dans un atelier français, disponibles dès ce week-end.
              Passez nous voir, nous vous conseillons la coupe et la couleur.
            </p>
            <div className="mt-6 flex gap-2 text-xs text-pine">
              <span className="rounded-full bg-sand px-3 py-1">#boutique</span>
              <span className="rounded-full bg-sand px-3 py-1">#nouvellecollection</span>
            </div>
          </aside>
        </section>

        <section id="avantages" className="border-y border-line bg-card/60">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-2 lg:grid-cols-4">
            {benefits.map((benefit, index) => (
              <article key={benefit.title} className="rise" style={{ animationDelay: `${index * 70}ms` }}>
                <h2 className="font-display text-2xl leading-tight">{benefit.title}</h2>
                <p className="mt-3 text-sm leading-6 text-muted">{benefit.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="fonctionnalites" className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.18em] text-gold">Fonctionnalités</p>
            <h2 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
              Tous les outils, une seule façon de travailler.
            </h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {listedTools().map((tool) => (
              <Link
                key={tool.slug}
                href={`/outils/${tool.slug}`}
                className="group rounded-3xl border border-line bg-card p-6 transition duration-300 hover:-translate-y-0.5 hover:border-pine/30"
              >
                <p className="text-xs uppercase tracking-[0.16em] text-gold">
                  {tool.minPlan === "free" ? "Dès Free" : tool.minPlan === "premium" ? "Premium" : "Pro"}
                </p>
                <h3 className="mt-3 font-display text-2xl">{tool.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{tool.summary}</p>
                <span className="mt-5 inline-block text-sm font-medium text-pine">
                  Ouvrir l'outil
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section id="fonctionnement" className="mx-auto max-w-6xl px-5 pb-8">
          <p className="text-xs uppercase tracking-[0.18em] text-gold">Fonctionnement</p>
          <h2 className="mt-3 font-display text-4xl tracking-tight">Trois étapes, puis vous publiez.</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ["1", "Vous décrivez", "Le commerce, le produit et le canal. Rien de plus."],
              ["2", "Commercia prépare", "Un texte d'exemple en démo, ou une rédaction réelle quand l'API est disponible."],
              ["3", "Vous gardez", "Copiez le résultat. Il reste dans votre historique, associé à votre compte."],
            ].map(([step, title, text]) => (
              <li key={step} className="rounded-3xl border border-line bg-card p-6">
                <p className="font-display text-3xl text-pine">{step}</p>
                <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="questions" className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-display text-4xl tracking-tight">Questions fréquentes</h2>
          <div className="mt-8 divide-y divide-line rounded-3xl border border-line bg-card">
            {[
              ["À qui s'adresse Commercia ?", "Aux commerces indépendants qui veulent préparer posts, fiches et promotions sans y passer la soirée."],
              ["Le mode démo est-il une vraie génération ?", "Non. Ce sont des exemples rédigés à l'avance, signalés comme tels. Ils n'appellent pas OpenAI."],
              ["Les offres sont-elles payantes aujourd'hui ?", "Non. Aucun paiement n'est encaissé. L'offre du compte est attribuée par l'administrateur."],
              ["Où sont enregistrés mes textes ?", "Sur le serveur de cette installation, liés à votre compte. Pas seulement dans le navigateur."],
            ].map(([question, answer]) => (
              <details key={question} className="px-6 py-4">
                <summary className="cursor-pointer font-medium">{question}</summary>
                <p className="mt-2 text-sm leading-6 text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="abonnements" className="mx-auto max-w-7xl px-5 pb-20">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs uppercase tracking-[0.18em] text-gold">Abonnements</p>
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
          <div className="rounded-[2rem] bg-pine px-8 py-12 text-white md:px-12">
            <h2 className="max-w-xl font-display text-4xl leading-tight">
              Ouvrez votre espace et rédigez votre première publication.
            </h2>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/inscription" className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-pine-deep">
                S'inscrire
              </Link>
              <Link href="/connexion" className="rounded-full border border-white/30 px-6 py-3 text-sm font-semibold">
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
