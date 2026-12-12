import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";

export default function ConnexionPage() {
  return (
    <AuthShell>
      <Suspense fallback={<div className="surface-card h-96 w-full animate-pulse" />}>
        <AuthForm mode="connexion" />
      </Suspense>
    </AuthShell>
  );
}
