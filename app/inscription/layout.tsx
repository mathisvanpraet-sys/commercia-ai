import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Inscription",
  description: "Créez votre compte Commercia AI.",
};

export default function InscriptionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
