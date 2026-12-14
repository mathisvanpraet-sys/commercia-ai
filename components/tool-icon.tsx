const icons: Record<string, string> = {
  instagram: "IG",
  facebook: "FB",
  descriptions: "PR",
  promotions: "OF",
  tiktok: "TT",
  calendrier: "7J",
  publications: "SO",
  assistant: "AM",
  visuels: "VI",
  plv: "PL",
  avis: "AV",
  videos: "VD",
  shopify: "SH",
};

const tones: Record<string, string> = {
  instagram: "from-[#f58529] via-[#dd2a7b] to-[#8134af]",
  facebook: "from-[#38bdf8] to-[#2563eb]",
  descriptions: "from-turquoise to-accent",
  promotions: "from-orange to-warm",
  tiktok: "from-[#67e8f9] to-[#111827]",
  calendrier: "from-violet to-accent-deep",
  publications: "from-accent to-violet",
  assistant: "from-electric to-accent-deep",
  visuels: "from-orange via-warm to-violet",
  plv: "from-[#fb923c] to-[#7c3aed]",
  avis: "from-turquoise to-[#0e7490]",
  videos: "from-warm to-accent-deep",
  shopify: "from-[#34d399] to-[#047857]",
};

export function ToolIcon({ slug, size = "md" }: { slug: string; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8 rounded-xl text-[10px]" : "h-12 w-12 rounded-2xl text-xs";
  return (
    <span
      className={`grid place-items-center bg-gradient-to-br font-bold text-white shadow-lg shadow-black/30 ${box} ${
        tones[slug] ?? "from-accent to-accent-deep"
      }`}
      aria-hidden
    >
      {icons[slug] ?? "AI"}
    </span>
  );
}
