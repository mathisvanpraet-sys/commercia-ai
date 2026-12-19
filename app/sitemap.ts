import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") || "https://commercia-ai.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/tarifs",
    "/connexion",
    "/inscription",
    "/contact",
    "/mentions-legales",
    "/confidentialite",
    "/conditions",
    "/cgv",
    "/cookies",
    "/guide",
  ];
  return paths.map((path) => ({
    url: `${SITE}${path}`,
    changeFrequency: path === "/" || path === "/tarifs" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/tarifs" ? 0.9 : 0.5,
  }));
}
