"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { fetchAccount, logoutAccount, type Account } from "@/lib/account";
import { isToolOperational } from "@/lib/billing/plan-access";
import { getTool, listedTools, minPlanLabel, planAllows, planName } from "@/lib/catalog";
import { BillingGraceBanner } from "@/components/billing-grace-banner";
import { Logo } from "@/components/logo";
import { ToolIcon } from "@/components/tool-icon";

const primaryLinks = [
  { href: "/dashboard", label: "Tableau de bord" },
  { href: "/creations", label: "Créations" },
];

const toolLinks = listedTools().map((tool) => ({
  href: `/outils/${tool.slug}`,
  label: tool.menu,
  slug: tool.slug,
}));

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAccount()
      .then((next) => {
        if (!active) return;
        setAccount(next);
      })
      .finally(() => {
        if (active) setLoadingAccount(false);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  async function logout() {
    try {
      await logoutAccount();
    } finally {
      window.location.assign("/");
    }
  }

  const ratio = account ? Math.min(100, Math.round((account.used / account.limit) * 100)) : 0;

  const nav = (
    <>
      <nav className="mt-8 flex flex-col gap-1">
        {primaryLinks.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className={`rounded-2xl px-3 py-2.5 text-sm transition ${
                active ? "bg-accent-soft font-semibold text-accent-deep" : "text-muted hover:bg-white hover:text-ink"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <p className="mt-6 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Outils</p>
      <nav className="mt-2 flex flex-col gap-1">
        {toolLinks.map((link) => {
          const active = pathname === link.href;
          const tool = getTool(link.slug);
          const planOk =
            !account || account.isAdmin || !tool || planAllows(account.plan, tool.minPlan);
          const opsOk = !account || account.isAdmin || isToolOperational(link.slug);
          const unlocked = planOk && opsOk;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition ${
                active ? "bg-accent-soft font-semibold text-accent-deep" : "text-muted hover:bg-white hover:text-ink"
              } ${unlocked ? "" : "opacity-70"}`}
            >
              <ToolIcon slug={link.slug} size="sm" />
              <span className="flex-1">{link.label}</span>
              {!unlocked && tool && (
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-warm">
                  {!planOk ? minPlanLabel(tool.minPlan) : "Bientôt"}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <nav className="mt-6 flex flex-col gap-1">
        {[
          { href: "/tarifs", label: "Abonnements" },
          { href: "/parametres", label: "Paramètres" },
        ].map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className={`rounded-2xl px-3 py-2.5 text-sm transition ${
                active ? "bg-accent-soft font-semibold text-accent-deep" : "text-muted hover:bg-white hover:text-ink"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </>
  );

  return (
    <div className="min-h-screen md:grid md:grid-cols-[280px_1fr]">
      {open && (
        <button
          type="button"
          aria-label="Fermer le menu"
          className="fixed inset-0 z-20 bg-ink/35 backdrop-blur-sm md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-[280px] flex-col overflow-y-auto border-r border-line bg-white/90 px-4 py-5 backdrop-blur-xl transition duration-300 md:static md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Link href="/dashboard" onClick={() => setOpen(false)}>
          <Logo />
        </Link>
        <div className="flex flex-1 flex-col">{nav}</div>

        <div className="mt-6 rounded-[1.25rem] border border-line bg-gradient-to-br from-white to-accent-soft/60 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-warm">
            {account?.isAdmin
              ? "Mode test admin"
              : `Offre ${account ? planName(account.plan) : loadingAccount ? "…" : "—"}`}
          </p>
          <p className="mt-2 text-sm font-semibold">{account?.name ?? (loadingAccount ? "Chargement…" : "Compte")}</p>
          <p className="mt-1 truncate text-xs text-muted">{account?.email ?? ""}</p>
          {account && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-[11px] text-muted">
                <span>Utilisées ce mois</span>
                <span>
                  {account.used} / {account.limit}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-sand">
                <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${ratio}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-muted">
                {account.remaining} restante{account.remaining > 1 ? "s" : ""}
              </p>
            </div>
          )}
          {account ? (
            <button type="button" onClick={logout} className="mt-3 text-sm font-medium text-accent hover:text-accent-deep">
              Se déconnecter
            </button>
          ) : (
            !loadingAccount && (
              <Link href="/connexion" className="mt-3 inline-block text-sm font-medium text-accent">
                Se connecter
              </Link>
            )
          )}
        </div>
      </aside>

      <div className="min-w-0">
        <div className="flex items-center justify-between border-b border-line bg-white/70 px-4 py-3 backdrop-blur md:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-full border border-line bg-card px-4 py-2 text-sm font-medium"
          >
            Menu
          </button>
          <Logo />
        </div>
        <div className="px-4 py-6 md:px-8 md:py-8">
          <BillingGraceBanner account={account} />
          {children}
        </div>
      </div>
    </div>
  );
}
