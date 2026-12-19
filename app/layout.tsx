import type { Metadata, Viewport } from "next";
import { Manrope, Sora } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") || "https://commercia-ai.com",
  ),
  title: {
    default: "Commercia AI — Marketing intelligent pour commerces",
    template: "%s · Commercia AI",
  },
  description:
    "Toute la puissance du marketing de votre commerce dans une seule plateforme intelligente. Studios visuels, campagnes et calendrier.",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Commercia AI",
    title: "Commercia AI — Marketing intelligent pour commerces",
    description:
      "Toute la puissance du marketing de votre commerce dans une seule plateforme intelligente. Studios visuels, campagnes et calendrier.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Commercia AI",
    description: "Marketing intelligent pour commerces indépendants.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#070b1a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${manrope.variable} ${sora.variable} h-full scroll-smooth antialiased`}
      data-scroll-behavior="smooth"
    >
      <body className="min-h-full">
        <a href="#contenu-principal" className="skip-link">
          Aller au contenu
        </a>
        {children}
      </body>
    </html>
  );
}
