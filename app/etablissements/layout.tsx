import { Suspense } from "react";
import { PrivateGate } from "@/components/private-gate";
import { SessionLoading } from "@/components/session-loading";

export const instant = false;

export default function EstablishmentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <PrivateGate>{children}</PrivateGate>
    </Suspense>
  );
}
