export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`relative grid h-9 w-9 place-items-center overflow-hidden rounded-2xl text-sm font-bold ${
          light ? "bg-white text-accent-deep" : "bg-gradient-to-br from-accent to-accent-deep text-white"
        }`}
        aria-hidden
      >
        <span className="absolute inset-0 opacity-30 [background:radial-gradient(circle_at_30%_20%,white,transparent_55%)]" />
        <span className="relative">C</span>
      </span>
      <span className={`font-display text-lg tracking-tight ${light ? "text-white" : "text-ink"}`}>
        Commercia<span className={light ? "text-white/70" : "text-accent"}> AI</span>
      </span>
    </span>
  );
}
