const days = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

function shop(fields: Record<string, string>) {
  return fields.commerce?.trim() || "votre commerce";
}

export function demoResult(tool: string, fields: Record<string, string>) {
  const name = shop(fields);
  const subject = fields.sujet || fields.produit || fields.offre || fields.activite || "votre actualité";

  if (tool === "instagram") {
    return `${name} met en avant ${subject}.\n\nPassez nous voir : nous prenons le temps de vous conseiller, sans rendez-vous.\n\n#commerce #boutique #${name.replace(/\s+/g, "")}`;
  }

  if (tool === "facebook" || tool === "publications") {
    const network = fields.reseau || "Facebook";
    return `${name} — ${subject}\n\nCette semaine, nous vous accueillons en boutique pour découvrir ${subject}. Dites-nous ce que vous cherchez, nous vous orientons simplement.\n\nÀ bientôt chez ${name}.\nPublication prévue pour ${network}.`;
  }

  if (tool === "descriptions") {
    return `${fields.produit || "Produit"}\n\n${name} propose ${fields.produit || "cet article"} pour un usage quotidien. ${fields.details || "Les détails que vous avez indiqués restent à vérifier avant publication."}\n\n• À publier sur : ${fields.canal || "votre fiche"}\n• Commerce : ${name}\n• À relire avant mise en ligne`;
  }

  if (tool === "promotions") {
    return `${fields.offre || "Offre du moment"}\n\nChez ${name}, ${fields.offre || "l'offre"} est valable ${fields.duree || "cette semaine"}, sur ${fields.canal || "nos canaux"}.\n\nPassez en boutique ou écrivez-nous pour en profiter.`;
  }

  if (tool === "tiktok") {
    return `1. Coulisses de ${name}\nAccroche : « Ce que les clients ne voient pas chez ${name}. »\nDéroulé : montrer le produit, le geste, le résultat.\nTexte à l'écran : ${subject}\n\n2. Le choix en ${fields.duree || "30 secondes"}\nAccroche : « Lequel vous emporteriez ? »\nDéroulé : trois options, une préférence, une invitation.\nTexte à l'écran : ${name}\n\n3. La question des clients\nAccroche : « On nous demande souvent ceci. »\nDéroulé : la question, la réponse, l'objet en main.\nTexte à l'écran : ${subject}`;
  }

  if (tool === "calendrier") {
    return days
      .map((day, index) => {
        const ideas = [
          `Présenter ${name}`,
          `Montrer ${subject}`,
          "Raconter un geste du métier",
          "Répondre à une question fréquente",
          "Mettre en avant un produit précis",
          "Inviter à passer en boutique",
          "Remercier les clients de la semaine",
        ];
        const channels = ["Instagram", "Facebook", "Story", "Instagram", "Facebook", "Vitrine", "Newsletter"];
        return `${day} | ${ideas[index]} | Une phrase simple pour ${name}, canal suggéré : ${channels[index]}.`;
      })
      .join("\n");
  }

  if (tool === "assistant") {
    return `## Diagnostic
${name} (${fields.activite || "commerce local"}) vise « ${fields.objectif || "développer sa visibilité"} ». Priorité : des actions simples, régulières, adaptées à ${fields.temps || "un temps limité"}.

## Stratégie sur 30 jours
1. Visibilité locale régulière
2. Preuve de savoir-faire
3. Invitation claire à venir

## Actions concrètes cette semaine
1. Publier 2 posts Instagram sur ${subject} — résultat : présence
2. Une story coulisses — résultat : proximité
3. Mettre à jour la vitrine ou la fiche Google — résultat : passage
4. Répondre aux messages sous 24 h — résultat : confiance
5. Noter 3 retours clients — résultat : idées de contenus

## Idées de contenus
- Coulisses du jour
- Produit du moment
- Question fréquente
- Invitation week-end

## Mesure
- Nombre de messages reçus
- Passage estimé en boutique
- Publications réellement publiées`;
  }

  return `${name} : exemple de texte pour ${subject}.`;
}
