import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") || "https://commercia-ai.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard",
        "/creations",
        "/parametres",
        "/etablissements",
        "/marketing",
        "/outils",
        "/studio",
        "/intelligence",
        "/business",
        "/retours",
        "/api",
        "/auth",
        "/reinitialiser",
        "/verifier-email",
        "/mot-de-passe-oublie",
      ],
    },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
