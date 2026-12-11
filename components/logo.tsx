export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`grid h-8 w-8 place-items-center rounded-xl text-sm font-semibold ${
          light ? "bg-white text-pine-deep" : "bg-pine text-white"
        }`}
      >
        C
      </span>
      <span className={`font-display text-lg tracking-tight ${light ? "text-white" : "text-ink"}`}>
        Commercia
      </span>
    </span>
  );
}
