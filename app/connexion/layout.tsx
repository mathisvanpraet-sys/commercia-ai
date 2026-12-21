import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Connectez-vous à votre espace Commercia AI.",
};

export default function ConnexionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
