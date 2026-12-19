"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { fetchAccountDetailed, logoutAccount, type Account } from "@/lib/account";
import { isToolOperational } from "@/lib/billing/plan-access";
import { minPlanLabel, planAllows, planName } from "@/lib/catalog";
import { NAV_CATEGORIES, toolsForCategory } from "@/lib/navigation";
import { STUDIOS } from "@/lib/studios";
import { readActiveEstablishment } from "@/lib/org/establishment-context";
import { readConfirmedOrganizationId } from "@/lib/org/org-api";
import { BillingGraceBanner } from "@/components/billing-grace-banner";
import { Logo } from "@/components/logo";
import { OrganizationSwitcher } from "@/components/org/organization-switcher";
import { ToolIcon } from "@/components/tool-icon";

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
  const [accountUnavailable, setAccountUnavailable] = useState(false);
  const [activeEstablishmentName, setActiveEstablishmentName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAccountDetailed()
      .then((result) => {
        if (!active) return;
        setAccount(result.account);
        setAccountUnavailable(Boolean(result.unavailable));
      })
      .finally(() => {
        if (active) setLoadingAccount(false);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    function syncEstablishment() {
      setActiveEstablishmentName(readActiveEstablishment(readConfirmedOrganizationId())?.name ?? null);
    }
    syncEstablishment();
    window.addEventListener("commercia-establishment-changed", syncEstablishment);
    window.addEventListener("storage", syncEstablishment);
    return () => {
      window.removeEventListener("commercia-establishment-changed", syncEstablishment);
      window.removeEventListener("storage", syncEstablishment);
    };
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
    if (pathname && pathname !== "/retours") {
      window.sessionStorage.setItem("commercia-last-path", pathname);
    }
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

  function linkClass(href: string) {
    const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
    return `flex min-h-11 items-center gap-3 rounded-2xl px-3 py-3 text-sm transition ${
      active
        ? "bg-accent-soft font-semibold text-electric"
        : "text-muted hover:bg-white/5 hover:text-ink"
    }`;
  }

  const nav = (
    <>
      {NAV_CATEGORIES.map((category) => {
        const tools = toolsForCategory(category);
        const links = (category.links ?? []).filter((link) => {
          if (!link.minPlan) return true;
          if (!account) return false;
          if (account.isAdmin) return true;
          return planAllows(account.plan, link.minPlan);
        });
        if (!tools.length && !links.length) return null;
        return (
          <div key={category.id} className={category.id === "primary" ? "mt-6" : "mt-5"}>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              {category.label}
            </p>
            <nav className="mt-2 flex flex-col gap-1" aria-label={category.label}>
              {links.map((link) => {
                const studio = STUDIOS.find((item) => item.href === link.href);
                const locked =
                  Boolean(studio) &&
                  Boolean(account) &&
                  !account?.isAdmin &&
                  !planAllows(account!.plan, studio!.minPlan);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className={`${linkClass(link.href)} ${locked ? "opacity-70" : ""}`}
                  >
                    <span className="flex-1">{link.label}</span>
                    {locked ? (
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-warm">
                        {minPlanLabel(studio!.minPlan)}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
              {tools.map((tool) => {
                const href = `/outils/${tool.slug}`;
                const planOk =
                  !account || account.isAdmin || planAllows(account.plan, tool.minPlan);
                const opsOk = !account || account.isAdmin || isToolOperational(tool.slug);
                const unlocked = planOk && opsOk;
                return (
                  <Link
                    key={tool.slug}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={`${linkClass(href)} ${unlocked ? "" : "opacity-70"}`}
                  >
                    <ToolIcon slug={tool.slug} size="sm" />
                    <span className="flex-1">{tool.menu}</span>
                    {!unlocked && (
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-warm">
                        {!planOk ? minPlanLabel(tool.minPlan) : "Indispo"}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        );
      })}
    </>
  );

  return (
    <div className="min-h-screen overflow-x-clip md:grid md:grid-cols-[280px_minmax(0,1fr)]">
      {open && (
        <button
          type="button"
          aria-label="Fermer le menu"
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        id="app-navigation"
        className={`shell-aside fixed inset-y-0 left-0 z-50 flex w-[min(100vw-3rem,280px)] max-w-full flex-col px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] transition duration-300 md:static md:z-auto md:w-auto md:translate-x-0 md:overflow-y-auto md:py-5 ${
          open
            ? "translate-x-0 pointer-events-auto"
            : "-translate-x-full pointer-events-none md:pointer-events-auto md:translate-x-0"
        }`}
      >
        <div className="sticky top-0 z-10 -mx-4 mb-2 flex items-center justify-between gap-3 border-b border-white/10 bg-[rgba(10,14,34,0.96)] px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:static md:mx-0 md:mb-0 md:border-0 md:bg-transparent md:px-0 md:py-0">
          <Link href="/dashboard" onClick={() => setOpen(false)} className="min-w-0">
            <Logo />
          </Link>
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-3 text-sm font-semibold text-ink md:hidden"
            aria-label="Fermer le menu"
            onClick={() => setOpen(false)}
          >
            ✕
          </button>
        </div>
        <div className="flex flex-1 flex-col overflow-y-auto overscroll-contain py-2">{nav}</div>

        {account ? <OrganizationSwitcher /> : null}

        <div className="mt-6 rounded-[1.25rem] border border-line bg-gradient-to-br from-white/10 to-violet/10 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-turquoise">
            {account?.isAdmin
              ? "Mode test admin"
              : `Offre ${account ? planName(account.plan) : loadingAccount ? "…" : "—"}`}
          </p>
          {account?.previewSimulation ? (
            <p className="mt-1.5 text-[11px] font-medium text-warm">
              Preview · simulations, aucun crédit débité
            </p>
          ) : (
            account &&
            !account.isAdmin &&
            account.mode === "demo" && (
              <p className="mt-1.5 text-[11px] font-medium text-warm">
                Mode démo · textes sans crédit (images hors démo)
              </p>
            )
          )}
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
                Vidéos indisponibles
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
          ) : accountUnavailable && !loadingAccount ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 min-h-10 text-sm font-medium text-warm hover:text-electric"
            >
              Compte indisponible · réessayer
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
        <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-canvas/85 px-4 py-3 backdrop-blur-xl pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="chip min-h-11 min-w-11"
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
        <main
          id="contenu-principal"
          tabIndex={-1}
          className="px-4 py-5 sm:px-5 md:px-8 md:py-8 outline-none"
        >
          <BillingGraceBanner account={account} />
          {activeEstablishmentName ? (
            <p className="mb-4 text-xs text-muted">
              Établissement actif :{" "}
              <Link href="/etablissements" className="font-semibold text-accent">
                {activeEstablishmentName}
              </Link>
            </p>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
