import { Suspense } from "react";
import type { Metadata } from "next";
import { PrivateGate } from "@/components/private-gate";
import { SessionLoading } from "@/components/session-loading";

export const instant = false;

export const metadata: Metadata = {
  title: "Établissements",
  description: "Gérez les établissements de votre organisation Commercia AI.",
};

export default function EstablishmentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <PrivateGate>{children}</PrivateGate>
    </Suspense>
  );
}
