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
  instagram: "from-[#f58529] to-[#dd2a7b]",
  facebook: "from-[#1877f2] to-[#0b5fcc]",
  descriptions: "from-accent to-accent-deep",
  promotions: "from-warm to-[#a85a28]",
  tiktok: "from-[#111] to-[#4a4a4a]",
  calendrier: "from-[#5b7cfa] to-[#3d5bd9]",
  publications: "from-accent to-warm",
  assistant: "from-[#0f766e] to-[#115e59]",
  visuels: "from-[#c2410c] to-[#9a3412]",
  plv: "from-[#b45309] to-[#92400e]",
  avis: "from-[#0e7490] to-[#155e75]",
  videos: "from-[#7c2d12] to-[#431407]",
  shopify: "from-[#047857] to-[#065f46]",
};

export function ToolIcon({ slug, size = "md" }: { slug: string; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8 rounded-xl text-[10px]" : "h-12 w-12 rounded-2xl text-xs";
  return (
    <span
      className={`grid place-items-center bg-gradient-to-br font-bold text-white shadow-lg shadow-black/10 ${box} ${
        tones[slug] ?? "from-accent to-accent-deep"
      }`}
      aria-hidden
    >
      {icons[slug] ?? "AI"}
    </span>
  );
}
