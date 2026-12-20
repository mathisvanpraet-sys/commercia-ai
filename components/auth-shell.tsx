import Link from "next/link";
import { Logo } from "@/components/logo";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#0b1228] via-[#1e1b4b] to-[#312e81] p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-16 top-20 h-64 w-64 rounded-full bg-electric/25 blur-3xl" />
          <div className="absolute bottom-10 right-0 h-72 w-72 rounded-full bg-accent-deep/30 blur-3xl" />
        </div>
        <Link href="/" className="relative">
          <Logo light />
        </Link>
        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">Commercia AI</p>
          <h2 className="mt-4 font-display text-4xl leading-tight">
            Toute la communication de votre commerce, dans un seul espace.
          </h2>
          <p className="mt-4 text-sm leading-7 text-white/75">
            Studios visuels, affiches, campagnes et bibliothèque — avec des quotas lisibles.
            {isPreviewAiSpendLocked()
              ? " Sur Preview, les générations sont des simulations."
              : ""}
          </p>
          <div className="mt-8 grid gap-3">
            {[
              "Studios organisés pour un commerce",
              "Limites d'offre visibles en un coup d'œil",
              "Historique lié à votre compte",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-sm">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-white/20 text-xs">✓</span>
                {item}
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-white/55">Sécurité via Supabase Auth · cookies httpOnly</p>
      </aside>
      <div className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-4 lg:hidden">
          <Link href="/">
            <Logo />
          </Link>
          <Link href="/" className="text-sm font-medium text-muted">
            Accueil
          </Link>
        </div>
        <main
          id="contenu-principal"
          tabIndex={-1}
          className="relative flex flex-1 items-center justify-center px-5 py-12 outline-none"
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute left-1/2 top-8 h-40 w-40 -translate-x-1/2 rounded-full bg-accent/10 blur-3xl" />
          </div>
          <div className="relative w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}
