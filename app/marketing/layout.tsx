import { Suspense } from "react";
import { PrivateGate } from "@/components/private-gate";

export const instant = false;

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <PrivateGate>{children}</PrivateGate>
    </Suspense>
  );
}
