import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export default function InscriptionPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="relative mx-auto flex w-full max-w-md flex-1 items-center px-5 py-16">
        <div className="pointer-events-none absolute inset-x-0 top-10 mx-auto h-40 w-40 rounded-full bg-warm/20 blur-3xl" />
        <Suspense fallback={<div className="surface-card h-96 w-full animate-pulse" />}>
          <AuthForm mode="inscription" />
        </Suspense>
      </main>
      <MarketingFooter />
    </div>
  );
}
