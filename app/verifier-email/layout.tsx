import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Vérifier l'e-mail",
  description: "Confirmez l'adresse e-mail de votre compte Commercia AI.",
};

export default function VerifyEmailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
