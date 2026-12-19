export function CommerceHeroArt() {
  return (
    <div className="relative float-soft">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-electric/25 via-accent-deep/15 to-transparent blur-2xl" />
      <div className="surface-card relative overflow-hidden p-5 md:p-6">
        <div className="mesh-panel absolute inset-0 opacity-90" />
        <div className="relative grid gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-electric to-accent-deep text-sm font-bold text-white">
                CA
              </span>
              <div>
                <p className="text-sm font-semibold">Boutique du Quai</p>
                <p className="text-xs text-muted">Design Studio · visuel vitrine</p>
              </div>
            </div>
            <span className="rounded-full border border-line bg-white/10 px-3 py-1 text-xs font-medium text-electric">
              Aperçu
            </span>
          </div>

          <article className="rounded-3xl border border-line bg-white/5 p-5">
            <p className="font-display text-2xl leading-tight text-ink">
              Collection printemps en vitrine.
            </p>
            <p className="mt-3 text-sm leading-7 text-muted">
              Illustration du principe : le visuel met en scène la boutique, le prix et le slogan
              restent composés ensuite pour rester exacts.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {["Visuel", "PLV", "Planning"].map((tag) => (
                <span key={tag} className="rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-electric">
                  {tag}
                </span>
              ))}
            </div>
          </article>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-line bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-warm">PLV Studio</p>
              <p className="mt-2 text-sm font-semibold">Affiche A3 vitrine</p>
            </div>
            <div className="rounded-2xl border border-line bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-electric">Calendrier</p>
              <p className="mt-2 text-sm font-semibold">Planning à préparer</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
