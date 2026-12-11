"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { fetchAccount, logoutAccount, type Account } from "@/lib/account";
import { listedTools, planName } from "@/lib/catalog";
import { Logo } from "@/components/logo";

const links = [
  { href: "/dashboard", label: "Tableau de bord" },
  { href: "/creations", label: "Créations" },
  ...listedTools().map((tool) => ({ href: `/outils/${tool.slug}`, label: tool.menu })),
  { href: "/tarifs", label: "Abonnements" },
  { href: "/parametres", label: "Paramètres" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    let active = true;
    fetchAccount().then((next) => {
      if (!active) return;
      setAccount(next);
      const privatePage = ["/dashboard", "/creations", "/outils", "/parametres"].some((path) =>
        pathname.startsWith(path)
      );
      if (!next && privatePage) router.replace("/connexion");
    });
    return () => {
      active = false;
    };
  }, [pathname, router]);

  async function logout() {
    await logoutAccount();
    router.push("/");
    router.refresh();
  }

  const nav = (
    <nav className="mt-8 flex flex-1 flex-col gap-1">
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => setOpen(false)}
            className={`rounded-2xl px-3 py-2.5 text-sm transition ${
              active ? "bg-sand font-semibold text-ink" : "text-muted hover:bg-white hover:text-ink"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-canvas md:grid md:grid-cols-[260px_1fr]">
      {open && (
        <button
          type="button"
          aria-label="Fermer le menu"
          className="fixed inset-0 z-20 bg-ink/30 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-[260px] flex-col overflow-y-auto border-r border-line bg-[#fbf8f3] px-4 py-5 transition duration-300 md:static md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Link href="/dashboard" onClick={() => setOpen(false)}>
          <Logo />
        </Link>
        {nav}
        <div className="rounded-2xl border border-line bg-card p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-gold">
            Offre {account ? planName(account.plan) : "invité"}
          </p>
          <p className="mt-2 text-sm font-medium">{account ? account.name : "Invité"}</p>
          <p className="mt-1 truncate text-xs text-muted">{account?.email ?? "Non connecté"}</p>
          {account ? (
            <button type="button" onClick={logout} className="mt-3 text-sm text-pine">
              Se déconnecter
            </button>
          ) : (
            <Link href="/connexion" className="mt-3 inline-block text-sm text-pine">
              Se connecter
            </Link>
          )}
        </div>
      </aside>

      <div className="min-w-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-full border border-line bg-card px-4 py-2 text-sm"
          >
            Menu
          </button>
          <Logo />
        </div>
        <div className="px-4 py-6 md:px-8 md:py-8">{children}</div>
      </div>
    </div>
  );
}
