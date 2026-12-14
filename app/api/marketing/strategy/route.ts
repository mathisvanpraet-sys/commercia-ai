import { withBusinessOrg } from "@/lib/server/org-route";
import { NextResponse } from "next/server";

/**
 * Deterministic strategy assistant (no paid LLM call in v1).
 * Returns editable suggestions based on sector / period / objective.
 */
export async function POST(request: Request) {
  const ctx = await withBusinessOrg("campaigns.write");
  if ("error" in ctx) return ctx.error;

  const body = await request.json().catch(() => null);
  const sector = typeof body?.sector === "string" ? body.sector.trim() : "commerce de proximité";
  const objective = typeof body?.objective === "string" ? body.objective.trim() : "Faire venir en boutique";
  const period = typeof body?.period === "string" ? body.period.trim() : "ce mois";
  const establishmentName =
    typeof body?.establishmentName === "string" ? body.establishmentName.trim() : "votre magasin";
  const budget = typeof body?.budget === "string" ? body.budget.trim() : "";

  const suggestions = {
    campaigns: [
      {
        name: `${period} — ${objective}`,
        objective,
        description: `Campagne locale pour ${establishmentName} (${sector}). Relisez et adaptez avant validation.`,
      },
      {
        name: `Animation vitrine — ${establishmentName}`,
        objective: "Trafic magasin",
        description: "Mise en avant produits phares + invitation à pousser la porte.",
      },
    ],
    publications: [
      `Story : coulisses de ${establishmentName} — ${objective.toLowerCase()}.`,
      `Post carrousel : 3 bonnes raisons de venir ${period}.`,
      `Publication Facebook : offre claire + horaires + adresse.`,
    ],
    promotions: [
      budget
        ? `Offre limitée calibrée pour un budget indicatif « ${budget} » (à valider en caisse).`
        : "Offre duo / -10 % sur un produit d'appel (à chiffrer).",
      "Carte fidélité : tampon ou code semaine.",
    ],
    slogans: [
      `${establishmentName} — tout près, tout juste.`,
      `Cette semaine chez ${establishmentName}.`,
      `Le goût du quartier, chez ${establishmentName}.`,
    ],
    inStore: [
      "Dégustation / démonstration 1 créneau week-end.",
      "Vitrine thématique + stop-rayon PLV.",
      "Accueil : phrase d'accroche affichée à l'entrée.",
    ],
    plv: ["Stop-rayon prix exact", "Affiche A3 opération", "Étiquette gondole"],
    calendarHints: [
      "J-7 : tease réseaux",
      "J-3 : rappel story",
      "Jour J : post + PLV en place",
      "J+2 : remerciement / UGC",
    ],
    editable: true,
    notice:
      "Suggestions locales modifiables — aucun chiffre de vente inventé. Aucun appel IA facturé sur cet endpoint v1.",
  };

  return NextResponse.json({ suggestions });
}
