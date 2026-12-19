import { Suspense } from "react";
import type { Metadata } from "next";
import { PrivateGate } from "@/components/private-gate";
import { SessionLoading } from "@/components/session-loading";

export const instant = false;

export const metadata: Metadata = {
  title: "Business Center",
  description: "Espace Business Commercia AI. Établissements, équipe et campagnes partagées restent en développement.",
};

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <PrivateGate>{children}</PrivateGate>
    </Suspense>
  );
}
