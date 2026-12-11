export function CommerceHeroArt() {
  return (
    <div className="relative float-soft">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-accent/20 via-warm/10 to-transparent blur-2xl" />
      <div className="surface-card relative overflow-hidden p-5 md:p-6">
        <div className="mesh-panel absolute inset-0 opacity-90" />
        <div className="relative grid gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-accent text-sm font-bold text-white">
                CA
              </span>
              <div>
                <p className="text-sm font-semibold">Boutique du Quai</p>
                <p className="text-xs text-muted">Publication Instagram · maintenant</p>
              </div>
            </div>
            <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-medium text-accent">Prêt</span>
          </div>

          <article className="rounded-3xl border border-white/70 bg-white/85 p-5 shadow-sm">
            <p className="font-display text-2xl leading-tight text-ink">
              La collection printemps vient d&apos;arriver en boutique.
            </p>
            <p className="mt-3 text-sm leading-7 text-muted">
              Coupes fluides, couleurs douces, pièces choisies pour la saison. Passez nous voir ce
              week-end — on vous aide à trouver la bonne taille.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {["#boutique", "#nouveauté", "#local"].map((tag) => (
                <span key={tag} className="rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent-deep">
                  {tag}
                </span>
              ))}
            </div>
          </article>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/70 bg-white/80 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-warm">Promotion</p>
              <p className="mt-2 text-sm font-semibold">-20 % sur la vitrine</p>
            </div>
            <div className="rounded-2xl border border-white/70 bg-white/80 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-accent">Calendrier</p>
              <p className="mt-2 text-sm font-semibold">7 posts prêts</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
