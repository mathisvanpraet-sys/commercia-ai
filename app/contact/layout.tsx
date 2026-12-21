import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contacter Commercia AI pour le support commercial et technique.",
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
