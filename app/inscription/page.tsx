import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export default function InscriptionPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-5 py-16">
        <Suspense>
          <AuthForm mode="inscription" />
        </Suspense>
      </main>
      <MarketingFooter />
    </div>
  );
}
