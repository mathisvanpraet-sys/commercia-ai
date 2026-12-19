import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Réinitialiser le mot de passe",
  description: "Choisissez un nouveau mot de passe pour votre compte Commercia AI.",
};

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
