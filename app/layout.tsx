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
    default: "Commercia AI — Contenu marketing pour commerces",
    template: "%s · Commercia AI",
  },
  description:
    "Rédigez publications, descriptions, promotions et visuels pour votre commerce indépendant. Abonnements Free à Business, paiement Stripe.",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Commercia AI",
    title: "Commercia AI — Contenu marketing pour commerces",
    description:
      "Outils IA pour commerces de proximité : réseaux sociaux, visuels, PLV, avis clients et calendrier marketing.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Commercia AI",
    description: "Contenu marketing IA pour commerces indépendants.",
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
        <div id="contenu-principal">{children}</div>
      </body>
    </html>
  );
}
