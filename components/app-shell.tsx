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

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.classList.toggle("nav-open", open);
    return () => document.body.classList.remove("nav-open");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function logout() {
    try {
      await logoutAccount();
    } finally {
      window.location.assign("/");
    }
  }

  const textUsed = account?.quotas?.text.used ?? account?.used ?? 0;
  const textLimit = account?.quotas?.text.limit ?? account?.limit ?? 0;
  const textRatio = textLimit > 0 ? Math.min(100, Math.round((textUsed / textLimit) * 100)) : 0;

  const nav = (
    <>
      <nav className="mt-6 flex flex-col gap-1" aria-label="Principal">
        {primaryLinks.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className={`min-h-11 rounded-2xl px-3 py-3 text-sm transition ${
                active
                  ? "bg-accent-soft font-semibold text-electric"
                  : "text-muted hover:bg-white/5 hover:text-ink"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <p className="mt-6 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
        Outils
      </p>
      <nav className="mt-2 flex flex-col gap-1" aria-label="Outils">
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
              className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 py-3 text-sm transition ${
                active
                  ? "bg-accent-soft font-semibold text-electric"
                  : "text-muted hover:bg-white/5 hover:text-ink"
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

      <nav className="mt-6 flex flex-col gap-1" aria-label="Compte">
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
              className={`min-h-11 rounded-2xl px-3 py-3 text-sm transition ${
                active
                  ? "bg-accent-soft font-semibold text-electric"
                  : "text-muted hover:bg-white/5 hover:text-ink"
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
    <div className="min-h-screen md:grid md:grid-cols-[280px_minmax(0,1fr)]">
      {open && (
        <button
          type="button"
          aria-label="Fermer le menu"
          className="fixed inset-0 z-20 bg-black/55 backdrop-blur-sm md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        id="app-navigation"
        className={`shell-aside fixed inset-y-0 left-0 z-30 flex w-[min(100vw-3rem,280px)] max-w-full flex-col overflow-y-auto px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] transition duration-300 md:static md:w-auto md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-hidden={!open ? undefined : undefined}
      >
        <div className="flex items-center justify-between gap-3">
          <Link href="/dashboard" onClick={() => setOpen(false)} className="min-w-0">
            <Logo />
          </Link>
          <button
            type="button"
            className="chip md:hidden"
            aria-label="Fermer le menu"
            onClick={() => setOpen(false)}
          >
            Fermer
          </button>
        </div>
        <div className="flex flex-1 flex-col">{nav}</div>

        <div className="mt-6 rounded-[1.25rem] border border-line bg-gradient-to-br from-white/10 to-violet/10 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-turquoise">
            {account?.isAdmin
              ? "Mode test admin"
              : `Offre ${account ? planName(account.plan) : loadingAccount ? "…" : "—"}`}
          </p>
          <p className="mt-2 text-sm font-semibold">
            {account?.name ?? (loadingAccount ? "Chargement…" : "Compte")}
          </p>
          <p className="mt-1 truncate text-xs text-muted">{account?.email ?? ""}</p>
          {account && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-[11px] text-muted">
                <span>Texte ce mois</span>
                <span>
                  {textUsed} / {textLimit}
                </span>
              </div>
              <div className="quota-bar">
                <span style={{ width: `${textRatio}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-muted">
                Images {account.quotas?.images.used ?? 0}/{account.quotas?.images.limit ?? 0}
                {" · "}
                Vidéos {account.quotas?.videos.used ?? 0}/{account.quotas?.videos.limit ?? 0}
              </p>
            </div>
          )}
          {account ? (
            <button
              type="button"
              onClick={logout}
              className="mt-3 min-h-10 text-sm font-medium text-electric hover:text-violet"
            >
              Se déconnecter
            </button>
          ) : (
            !loadingAccount && (
              <Link
                href="/connexion"
                className="mt-3 inline-flex min-h-10 items-center text-sm font-medium text-electric"
              >
                Se connecter
              </Link>
            )
          )}
        </div>
      </aside>

      <div className="min-w-0">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-canvas/85 px-4 py-3 backdrop-blur-xl pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="chip min-w-11"
            aria-expanded={open}
            aria-controls="app-navigation"
            aria-label="Ouvrir le menu"
          >
            <span aria-hidden className="mr-2 inline-flex flex-col gap-1">
              <span className="block h-0.5 w-4 rounded bg-current" />
              <span className="block h-0.5 w-4 rounded bg-current" />
              <span className="block h-0.5 w-4 rounded bg-current" />
            </span>
            Menu
          </button>
          <Logo />
        </div>
        <div className="px-4 py-5 sm:px-5 md:px-8 md:py-8">
          <BillingGraceBanner account={account} />
          {children}
        </div>
      </div>
    </div>
  );
}
