/**
 * Deterministic text overlay for AI product visuals.
 * Exact prices/slogans/dates are composed in canvas — never left to the image model.
 */

export type OverlayLayoutId = "bottom-bar" | "top-banner" | "price-corner";

export type ImageOverlaySpec = {
  shopName: string;
  title: string;
  slogan: string;
  price: string;
  promo: string;
  dateLabel: string;
  layout: OverlayLayoutId;
  textColor: string;
  accentColor: string;
  panelOpacity: number;
};

export const OVERLAY_LAYOUT_OPTIONS: Array<{ id: OverlayLayoutId; label: string }> = [
  { id: "bottom-bar", label: "Bandeau bas" },
  { id: "top-banner", label: "Bandeau haut" },
  { id: "price-corner", label: "Prix en coin" },
];

export function buildOverlayFromFields(
  fields: Record<string, string>,
  layout: OverlayLayoutId = "bottom-bar",
): ImageOverlaySpec {
  return {
    shopName: (fields.commerce ?? "").trim().slice(0, 80),
    title: (fields.produit ?? "").trim().slice(0, 80),
    slogan: (fields.texte ?? "").trim().slice(0, 120),
    price: (fields.prix ?? "").trim().slice(0, 40),
    promo: (fields.promo ?? "").trim().slice(0, 60),
    dateLabel: (fields.date ?? "").trim().slice(0, 60),
    layout,
    textColor: "#ffffff",
    accentColor: "#38bdf8",
    panelOpacity: 0.72,
  };
}

export function overlayHasContent(spec: ImageOverlaySpec) {
  return Boolean(
    spec.shopName || spec.title || spec.slogan || spec.price || spec.promo || spec.dateLabel,
  );
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function panel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opacity: number,
) {
  ctx.fillStyle = `rgba(7, 11, 26, ${opacity})`;
  ctx.fillRect(x, y, w, h);
}

/**
 * Compose an exact-text overlay onto a loaded image (browser canvas).
 * Returns a Blob (PNG or JPEG). Does not call OpenAI.
 */
export async function composeImageWithOverlay(input: {
  imageUrl: string;
  width: number;
  height: number;
  overlay: ImageOverlaySpec;
  mime?: "image/png" | "image/jpeg";
  quality?: number;
}): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("La composition hybride nécessite un navigateur.");
  }
  const image = await loadCrossOriginImage(input.imageUrl);
  const canvas = document.createElement("canvas");
  canvas.width = input.width;
  canvas.height = input.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible.");

  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  drawOverlay(ctx, canvas.width, canvas.height, input.overlay);

  const mime = input.mime ?? "image/png";
  const quality = input.quality ?? 0.92;
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((next) => resolve(next), mime, quality),
  );
  if (!blob) throw new Error("Export image impossible.");
  return blob;
}

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  overlay: ImageOverlaySpec,
) {
  if (!overlayHasContent(overlay)) return;

  const pad = Math.round(Math.min(width, height) * 0.045);
  const unit = Math.min(width, height);

  ctx.textBaseline = "top";
  ctx.fillStyle = overlay.textColor;

  if (overlay.layout === "top-banner") {
    const h = Math.round(height * 0.28);
    panel(ctx, 0, 0, width, h, overlay.panelOpacity);
    let y = pad;
    if (overlay.shopName) {
      ctx.font = `600 ${Math.round(unit * 0.035)}px "Sora", "Manrope", sans-serif`;
      ctx.fillStyle = overlay.accentColor;
      ctx.fillText(overlay.shopName, pad, y);
      y += Math.round(unit * 0.05);
    }
    ctx.fillStyle = overlay.textColor;
    if (overlay.title) {
      ctx.font = `700 ${Math.round(unit * 0.055)}px "Sora", "Manrope", sans-serif`;
      for (const line of wrapLines(ctx, overlay.title, width - pad * 2, 2)) {
        ctx.fillText(line, pad, y);
        y += Math.round(unit * 0.06);
      }
    }
    if (overlay.slogan) {
      ctx.font = `500 ${Math.round(unit * 0.032)}px "Manrope", sans-serif`;
      for (const line of wrapLines(ctx, overlay.slogan, width - pad * 2, 2)) {
        ctx.fillText(line, pad, y);
        y += Math.round(unit * 0.04);
      }
    }
    drawPriceBlock(ctx, width, height, overlay, "top");
    return;
  }

  if (overlay.layout === "price-corner") {
    if (overlay.shopName || overlay.title || overlay.slogan) {
      const h = Math.round(height * 0.22);
      panel(ctx, 0, height - h, width, h, overlay.panelOpacity * 0.9);
      let y = height - h + pad * 0.7;
      if (overlay.shopName) {
        ctx.font = `600 ${Math.round(unit * 0.03)}px "Manrope", sans-serif`;
        ctx.fillStyle = overlay.accentColor;
        ctx.fillText(overlay.shopName, pad, y);
        y += Math.round(unit * 0.042);
      }
      ctx.fillStyle = overlay.textColor;
      if (overlay.title) {
        ctx.font = `700 ${Math.round(unit * 0.045)}px "Sora", sans-serif`;
        ctx.fillText(overlay.title.slice(0, 42), pad, y);
        y += Math.round(unit * 0.05);
      }
      if (overlay.slogan) {
        ctx.font = `500 ${Math.round(unit * 0.028)}px "Manrope", sans-serif`;
        ctx.fillText(overlay.slogan.slice(0, 60), pad, y);
      }
    }
    drawPriceBlock(ctx, width, height, overlay, "corner");
    return;
  }

  // bottom-bar (default)
  const h = Math.round(height * 0.32);
  panel(ctx, 0, height - h, width, h, overlay.panelOpacity);
  let y = height - h + pad;
  if (overlay.shopName) {
    ctx.font = `600 ${Math.round(unit * 0.032)}px "Manrope", sans-serif`;
    ctx.fillStyle = overlay.accentColor;
    ctx.fillText(overlay.shopName, pad, y);
    y += Math.round(unit * 0.045);
  }
  ctx.fillStyle = overlay.textColor;
  if (overlay.title) {
    ctx.font = `700 ${Math.round(unit * 0.052)}px "Sora", sans-serif`;
    for (const line of wrapLines(ctx, overlay.title, width - pad * 2 - Math.round(width * 0.28), 2)) {
      ctx.fillText(line, pad, y);
      y += Math.round(unit * 0.055);
    }
  }
  if (overlay.slogan) {
    ctx.font = `500 ${Math.round(unit * 0.03)}px "Manrope", sans-serif`;
    for (const line of wrapLines(ctx, overlay.slogan, width - pad * 2 - Math.round(width * 0.28), 2)) {
      ctx.fillText(line, pad, y);
      y += Math.round(unit * 0.038);
    }
  }
  if (overlay.dateLabel) {
    ctx.font = `500 ${Math.round(unit * 0.026)}px "Manrope", sans-serif`;
    ctx.fillStyle = "rgba(238,242,255,0.85)";
    ctx.fillText(overlay.dateLabel, pad, height - pad - Math.round(unit * 0.03));
  }
  drawPriceBlock(ctx, width, height, overlay, "bottom");
}

function drawPriceBlock(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  overlay: ImageOverlaySpec,
  mode: "top" | "bottom" | "corner",
) {
  if (!overlay.price && !overlay.promo) return;
  const unit = Math.min(width, height);
  const boxW = Math.round(width * 0.28);
  const boxH = Math.round(unit * (overlay.promo ? 0.16 : 0.11));
  const x =
    mode === "corner"
      ? width - boxW - Math.round(unit * 0.04)
      : width - boxW - Math.round(unit * 0.04);
  const y =
    mode === "top"
      ? Math.round(unit * 0.04)
      : mode === "corner"
        ? Math.round(unit * 0.04)
        : height - boxH - Math.round(unit * 0.04);

  ctx.fillStyle = overlay.accentColor;
  ctx.beginPath();
  const r = Math.round(unit * 0.02);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + boxW, y, x + boxW, y + boxH, r);
  ctx.arcTo(x + boxW, y + boxH, x, y + boxH, r);
  ctx.arcTo(x, y + boxH, x, y, r);
  ctx.arcTo(x, y, x + boxW, y, r);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#07101f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (overlay.promo) {
    ctx.font = `700 ${Math.round(unit * 0.028)}px "Manrope", sans-serif`;
    ctx.fillText(overlay.promo.slice(0, 24), x + boxW / 2, y + boxH * 0.32);
    ctx.font = `800 ${Math.round(unit * 0.045)}px "Sora", sans-serif`;
    ctx.fillText((overlay.price || "").slice(0, 16), x + boxW / 2, y + boxH * 0.68);
  } else {
    ctx.font = `800 ${Math.round(unit * 0.048)}px "Sora", sans-serif`;
    ctx.fillText((overlay.price || "").slice(0, 16), x + boxW / 2, y + boxH / 2);
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
}

function loadCrossOriginImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Impossible de charger le visuel pour la composition."));
    image.src = src;
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
