import { Suspense } from "react";
import type { Metadata } from "next";
import { PrivateGate } from "@/components/private-gate";
import { SessionLoading } from "@/components/session-loading";

export const instant = false;

export const metadata: Metadata = {
  title: "Marketing Intelligence",
  description: "Suivi réel des créations, campagnes et plannings Commercia AI.",
};

export default function IntelligenceLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <PrivateGate>{children}</PrivateGate>
    </Suspense>
  );
}
