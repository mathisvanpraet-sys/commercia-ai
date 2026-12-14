import type { MarketingPost } from "./types.ts";

function q(params: Record<string, string>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value.trim()) search.set(key, value.trim().slice(0, 500));
  }
  search.set("prefill", "1");
  return search.toString();
}

export function toolLinkForPost(
  post: MarketingPost,
  companyName: string,
): { label: string; href: string }[] {
  const links: { label: string; href: string }[] = [];
  const network = post.network.toLowerCase();

  if (network.includes("instagram")) {
    links.push({
      label: "Ouvrir Instagram",
      href: `/outils/instagram?${q({
        commerce: companyName,
        sujet: post.subject || post.hook,
        style: "Accueillant",
      })}`,
    });
  }
  if (network.includes("facebook")) {
    links.push({
      label: "Ouvrir Facebook",
      href: `/outils/facebook?${q({
        commerce: companyName,
        sujet: post.subject || post.hook,
        style: "Chaleureux",
      })}`,
    });
  }
  if (network.includes("tiktok")) {
    links.push({
      label: "Ouvrir TikTok",
      href: `/outils/tiktok?${q({
        commerce: companyName,
        sujet: post.subject || post.hook,
        duree: "30 secondes",
      })}`,
    });
  }

  if (post.contentType === "Promotion" || /promo|offre|solde/i.test(post.subject + post.body)) {
    links.push({
      label: "Ouvrir Promotions",
      href: `/outils/promotions?${q({
        commerce: companyName,
        offre: post.subject,
        avantage: post.hook || post.cta,
        duree: "Cette semaine",
      })}`,
    });
  }

  links.push({
    label: "Créer le visuel",
    href: `/outils/visuels?${q({
      produit: post.subject,
      description: post.visualIdea || post.body.slice(0, 200),
      prix: "",
      texte: [post.hook, post.cta].filter(Boolean).join(" — "),
      format: "Instagram carré",
      style: "Promo flash",
    })}`,
  });

  links.push({
    label: "Créer une affiche",
    href: `/outils/plv?${q({
      productName: post.subject,
      description: post.visualIdea || post.body.slice(0, 200),
      adCopy: post.hook || post.cta,
      storeName: companyName,
      support: post.contentType === "Promotion" ? "Affiche promotionnelle" : "Affiche vitrine",
      format: "A3 portrait",
      style: "Commercial",
    })}`,
  });

  return links;
}
