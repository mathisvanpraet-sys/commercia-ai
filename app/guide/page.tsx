import type { Metadata } from "next";
import Link from "next/link";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export const metadata: Metadata = {
  title: "Guide des testeurs",
  description:
    "Guide d'accueil Commercia AI pour commerçants testeurs : compte, offres, simulations Preview, retours.",
  robots: { index: false, follow: false },
};

const plans = [
  {
    name: "Free",
    text: "Découverte : Social Studio, bibliothèque et 5 textes d'accompagnement. Pas d’images.",
  },
  {
    name: "Premium",
    text: "80 textes et 20 images par mois. Design Studio, PLV Studio, Campaign Studio, avis clients et textes d'accompagnement.",
  },
  {
    name: "Pro",
    text: "300 textes et 50 images par mois. Calendrier marketing, Assistant et Video Studio (storyboard, sans vidéo générée), en plus de Premium.",
  },
  {
    name: "Business",
    text: "1 000 textes et 150 images par mois. Business Center, établissements, équipe, campagnes partagées, bibliothèque et calendrier centralisés : en développement, pas encore opérationnels.",
  },
];

export default function TesterGuidePage() {
  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <main id="contenu-principal" tabIndex={-1} className="mx-auto max-w-3xl px-5 py-16 outline-none">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-turquoise">
          Guide d&apos;accueil testeurs
        </p>
        <h1 className="page-title mt-3 font-display tracking-tight">
          Bienvenue sur Commercia AI
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted">
          Ce guide s&apos;adresse aux commerçants qui testent la plateforme. Il décrit uniquement ce
          qui fonctionne aujourd&apos;hui. La bêta se déroule sur un environnement Preview protégé,
          distinct de la Production.
        </p>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">1. Présentation</h2>
          <p className="text-sm leading-7 text-muted">
            Commercia AI aide un commerce indépendant à créer visuels, affiches, publications et
            plannings depuis un seul espace. Vous rédigez une consigne, vous relisez le résultat, puis
            vous publiez vous-même. L&apos;application ne publie pas à votre place sur les réseaux.
          </p>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">2. Fonctionnement</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-7 text-muted">
            <li>Vous créez un compte et confirmez votre e-mail.</li>
            <li>Vous indiquez le nom de votre commerce dans Paramètres.</li>
            <li>Vous choisissez un studio dans le menu, selon votre offre.</li>
            <li>Vous obtenez un visuel, une affiche ou un texte d&apos;accompagnement, puis vous le copiez ou le téléchargez.</li>
            <li>Vous retrouvez vos essais dans la bibliothèque lorsque l&apos;enregistrement serveur réussit. Sur cette bêta, un échec d&apos;enregistrement est affiché clairement.</li>
          </ol>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">3. Créer un compte et se connecter</h2>
          <p className="text-sm leading-7 text-muted">
            Ouvrez <Link href="/inscription">Inscription</Link>, renseignez votre nom, un e-mail et
            un mot de passe d&apos;au moins 8 caractères. Confirmez ensuite l&apos;e-mail reçu, y
            compris dans les indésirables. Revenez sur{" "}
            <Link href="/connexion">Connexion</Link>. Si vous avez oublié le mot de passe, utilisez{" "}
            <Link href="/mot-de-passe-oublie">Mot de passe oublié</Link>.
          </p>
          <p className="text-sm leading-7 text-muted">
            L&apos;accès à cette bêta demande aussi une invitation Vercel. La protection de
            l&apos;environnement Preview reste active.
          </p>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">4. Les quatre abonnements</h2>
          <ul className="space-y-3">
            {plans.map((plan) => (
              <li key={plan.name} className="rounded-2xl border border-line bg-card px-4 py-3 text-sm leading-6 text-muted">
                <strong className="text-ink">{plan.name}.</strong> {plan.text}
              </li>
            ))}
          </ul>
          <p className="text-sm leading-7 text-muted">
            Pendant cette bêta, aucun paiement n&apos;est demandé. Lisez les offres sur{" "}
            <Link href="/tarifs">Tarifs</Link> pour comprendre les différences.
          </p>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">5. Fonctionnalités accessibles</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-muted">
            <li>Free : Social Studio, Intelligence, bibliothèque et textes d&apos;accompagnement.</li>
            <li>Premium : Design Studio, PLV Studio, Campaign Studio, avis clients.</li>
            <li>Pro : calendrier marketing, Assistant et Video Studio (storyboard uniquement).</li>
            <li>Business : quotas 1 000 textes et 150 images. Les écrans Business Center restent visibles selon l&apos;offre, mais établissements, équipe et campagnes partagées sont en développement.</li>
            <li>Compte : tableau de bord, bibliothèque, paramètres, aide, contact et retours.</li>
          </ul>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">6. Fonctionnalités encore indisponibles</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-muted">
            <li>Vidéos IA : écran marqué Indisponible, aucune génération. Un storyboard n&apos;est pas une vidéo.</li>
            <li>Shopify : connexion boutique non ouverte.</li>
            <li>Business Center : établissements, équipe, campagnes d&apos;équipe, bibliothèque et calendrier centralisés — en développement.</li>
            <li>Bibliothèque Preview : l&apos;enregistrement des simulations exige le client administratif serveur. Sans lui, le résultat s&apos;affiche mais n&apos;entre pas dans Mes créations.</li>
            <li>Paiement et changement d&apos;offre en self-service : fermés sur cette bêta.</li>
            <li>Pages légales : brouillons à compléter, non validés.</li>
          </ul>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">7. Mode simulation Preview</h2>
          <p className="text-sm leading-7 text-muted">
            Sur Preview, les textes, visuels, affiches, calendriers et plans d&apos;actions sont des
            simulations. Aucun appel IA réel n&apos;est effectué. Aucun crédit n&apos;est débité. Les
            quotas restent visibles pour que vous compreniez chaque formule. Les résultats sont
            marqués comme exemples ou démo.
          </p>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">8. Signaler un bug</h2>
          <p className="text-sm leading-7 text-muted">
            Connectez-vous, ouvrez <Link href="/retours">Vos retours</Link>, choisissez un sujet de
            type bug, puis indiquez la page, l&apos;appareil, les étapes, le résultat attendu et le
            résultat obtenu. Joignez une capture si possible. N&apos;envoyez jamais de mot de passe
            ni de données clients réelles.
          </p>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">9. Envoyer une suggestion</h2>
          <p className="text-sm leading-7 text-muted">
            Utilisez la même page <Link href="/retours">Vos retours</Link> et décrivez l&apos;idée,
            le moment où elle vous serait utile dans votre commerce, et ce qui manque aujourd&apos;hui.
            Une suggestion n&apos;est pas un bug.
          </p>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="font-display text-3xl tracking-tight">10. Donner votre avis</h2>
          <p className="text-sm leading-7 text-muted">
            Toujours depuis <Link href="/retours">Vos retours</Link>, dites ce qui a été simple, ce
            qui a ralenti votre essai, et si les textes d&apos;exemple vous semblent utiles pour un
            commerce comme le vôtre. Un avis honnête aide plus qu&apos;un compliment général.
          </p>
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/inscription" className="btn-primary">
            Créer un compte
          </Link>
          <Link href="/aide" className="btn-secondary">
            Aide
          </Link>
          <Link href="/retours" className="btn-secondary">
            Vos retours
          </Link>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
