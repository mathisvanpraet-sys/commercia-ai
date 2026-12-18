import { Suspense } from "react";
import type { Metadata } from "next";
import { PrivateGate } from "@/components/private-gate";
import { SessionLoading } from "@/components/session-loading";

export const instant = false;

export const metadata: Metadata = {
  title: "Outils",
  description: "Outils marketing Commercia AI selon votre formule.",
};

export default function OutilsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <PrivateGate>{children}</PrivateGate>
    </Suspense>
  );
}
