export type DiscountRoundMode = "integer" | "one-decimal";

export type PriceDisplayMode =
  | "percent"
  | "strikethrough"
  | "promo-only"
  | "custom-badge";

export type PriceParseResult =
  | { ok: true; value: number; formatted: string }
  | { ok: false; reason: "empty" | "invalid" | "negative" };

export type DiscountResult =
  | {
      ok: true;
      percent: number;
      badge: string;
      roundedLabel: string;
    }
  | {
      ok: false;
      reason:
        | "missing-original"
        | "missing-promo"
        | "invalid"
        | "promo-higher"
        | "zero-original"
        | "no-discount";
      message: string;
    };

/** Parse French/EU price strings like "28 €", "28,90", "99.90€". */
export function parseEuroPrice(raw: string): PriceParseResult {
  const text = (raw ?? "").trim();
  if (!text) return { ok: false, reason: "empty" };

  let normalized = text
    .replace(/\s/g, "")
    .replace(/€/gi, "")
    .replace(/euros?/gi, "");

  // 1.234,56 → 1234.56 ; 1,234.56 stays ; 28,90 → 28.90
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/,/g, "");
  } else if (normalized.includes(",") && !normalized.includes(".")) {
    normalized = normalized.replace(",", ".");
  } else {
    normalized = normalized.replace(/,/g, "");
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return { ok: false, reason: "invalid" };
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return { ok: false, reason: "invalid" };
  if (value < 0) return { ok: false, reason: "negative" };

  return { ok: true, value, formatted: formatEuroPrice(value) };
}

export function formatEuroPrice(value: number): string {
  const fixed = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(".", ",");
  return `${fixed} €`;
}

export function roundDiscountPercent(percent: number, mode: DiscountRoundMode): number {
  if (!Number.isFinite(percent) || percent < 0) return 0;
  if (mode === "integer") return Math.round(percent);
  return Math.round(percent * 10) / 10;
}

export function formatDiscountLabel(percent: number, mode: DiscountRoundMode): string {
  const rounded = roundDiscountPercent(percent, mode);
  if (mode === "one-decimal" && !Number.isInteger(rounded)) {
    return `-${rounded.toFixed(1).replace(".", ",")} %`;
  }
  return `-${Math.round(rounded)} %`;
}

/**
 * percent = ((original - promo) / original) × 100
 * Never invents a discount when prices are incomplete.
 */
export function computeDiscount(input: {
  priceOriginal: string;
  pricePromo: string;
  roundMode?: DiscountRoundMode;
}): DiscountResult {
  const roundMode = input.roundMode ?? "integer";
  const original = parseEuroPrice(input.priceOriginal);
  const promo = parseEuroPrice(input.pricePromo);

  if (!original.ok && original.reason === "empty" && (!promo.ok && promo.reason === "empty")) {
    return { ok: false, reason: "missing-original", message: "Indiquez un prix initial et un prix promo." };
  }
  if (!original.ok) {
    if (original.reason === "empty") {
      return { ok: false, reason: "missing-original", message: "Indiquez le prix initial pour calculer la réduction." };
    }
    return {
      ok: false,
      reason: original.reason === "negative" ? "invalid" : "invalid",
      message: "Prix initial invalide (nombre positif attendu).",
    };
  }
  if (!promo.ok) {
    if (promo.reason === "empty") {
      return { ok: false, reason: "missing-promo", message: "Indiquez le prix promotionnel pour calculer la réduction." };
    }
    return {
      ok: false,
      reason: "invalid",
      message: "Prix promotionnel invalide (nombre positif attendu).",
    };
  }
  if (original.value === 0) {
    return { ok: false, reason: "zero-original", message: "Le prix initial doit être supérieur à 0." };
  }
  if (promo.value > original.value) {
    return {
      ok: false,
      reason: "promo-higher",
      message: "Le prix promotionnel ne peut pas être supérieur au prix initial.",
    };
  }
  if (promo.value === original.value) {
    return {
      ok: false,
      reason: "no-discount",
      message: "Aucune réduction : les deux prix sont identiques.",
    };
  }

  const percent = ((original.value - promo.value) / original.value) * 100;
  const roundedLabel = formatDiscountLabel(percent, roundMode);
  return {
    ok: true,
    percent,
    badge: roundedLabel,
    roundedLabel,
  };
}

export function resolvePricePresentation(input: {
  priceOriginal: string;
  pricePromo: string;
  displayMode: PriceDisplayMode;
  customBadge?: string;
  roundMode?: DiscountRoundMode;
}): {
  showPricePanel: boolean;
  showOriginal: boolean;
  showPromo: boolean;
  badge: string;
  showBadge: boolean;
  error: string | null;
  discount: DiscountResult | null;
} {
  const original = parseEuroPrice(input.priceOriginal);
  const promo = parseEuroPrice(input.pricePromo);
  const discount =
    original.ok && promo.ok
      ? computeDiscount({
          priceOriginal: input.priceOriginal,
          pricePromo: input.pricePromo,
          roundMode: input.roundMode,
        })
      : null;

  if (discount && !discount.ok && discount.reason === "promo-higher") {
    return {
      showPricePanel: false,
      showOriginal: false,
      showPromo: false,
      badge: "",
      showBadge: false,
      error: discount.message,
      discount,
    };
  }

  if (input.displayMode === "custom-badge") {
    const badge = (input.customBadge ?? "").trim().slice(0, 40);
    return {
      showPricePanel: Boolean((original.ok && original.value >= 0) || (promo.ok && promo.value >= 0)),
      showOriginal: Boolean(original.ok && promo.ok),
      showPromo: Boolean(promo.ok) || Boolean(original.ok),
      badge,
      showBadge: Boolean(badge),
      error: null,
      discount,
    };
  }

  if (input.displayMode === "promo-only") {
    return {
      showPricePanel: Boolean(promo.ok || original.ok),
      showOriginal: false,
      showPromo: true,
      badge: discount && discount.ok ? discount.badge : "",
      showBadge: false,
      error: null,
      discount,
    };
  }

  if (input.displayMode === "strikethrough") {
    return {
      showPricePanel: Boolean(original.ok || promo.ok),
      showOriginal: Boolean(original.ok && promo.ok),
      showPromo: Boolean(promo.ok) || Boolean(original.ok),
      badge: discount && discount.ok ? discount.badge : "PROMO",
      showBadge: Boolean(discount && discount.ok),
      error: null,
      discount,
    };
  }

  // percent
  return {
    showPricePanel: Boolean(original.ok || promo.ok),
    showOriginal: Boolean(original.ok && promo.ok),
    showPromo: Boolean(promo.ok) || Boolean(original.ok),
    badge: discount && discount.ok ? discount.badge : "",
    showBadge: Boolean(discount && discount.ok),
    error: null,
    discount,
  };
}
