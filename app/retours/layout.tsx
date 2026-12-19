import { Suspense } from "react";
import type { Metadata } from "next";
import { PrivateGate } from "@/components/private-gate";
import { SessionLoading } from "@/components/session-loading";

export const instant = false;

export const metadata: Metadata = {
  title: "Vos retours",
  description: "Envoyez un problème, un point apprécié ou une amélioration à l'équipe Commercia AI.",
};

export default function RetoursLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <PrivateGate>{children}</PrivateGate>
    </Suspense>
  );
}
