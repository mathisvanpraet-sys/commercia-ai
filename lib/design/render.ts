import { getDesignFormat } from "./formats.ts";
import type { DesignDraft } from "./spec.ts";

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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Impossible de charger la photo."));
    image.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function renderDesignPoster(input: {
  draft: DesignDraft;
  photoDataUrl?: string | null;
}): Promise<HTMLCanvasElement> {
  if (typeof document === "undefined") {
    throw new Error("Le rendu Design Studio nécessite un navigateur.");
  }
  const format = getDesignFormat(input.draft.formatId);
  const canvas = document.createElement("canvas");
  canvas.width = format.width;
  canvas.height = format.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible.");

  const { width: w, height: h } = canvas;
  const draft = input.draft;
  const unit = Math.min(w, h);
  const pad = Math.round(unit * 0.07);

  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, draft.primaryColor);
  gradient.addColorStop(1, draft.secondaryColor);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  if (input.photoDataUrl) {
    try {
      const photo = await loadImage(input.photoDataUrl);
      const scale = Math.max(w / photo.width, h / photo.height);
      const dw = photo.width * scale;
      const dh = photo.height * scale;
      ctx.drawImage(photo, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.fillStyle = "rgba(8,12,28,0.38)";
      ctx.fillRect(0, 0, w, h);
    } catch {
      // keep gradient
    }
  }

  ctx.fillStyle = draft.secondaryColor;
  if (draft.layout === "promo") {
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.lineTo(w, h * 0.5);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.globalAlpha = 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (draft.layout === "editorial") {
    ctx.fillRect(0, 0, Math.round(w * 0.035), h);
  } else if (draft.layout === "minimal") {
    ctx.strokeStyle = draft.secondaryColor;
    ctx.lineWidth = Math.max(4, unit * 0.012);
    ctx.strokeRect(pad * 0.55, pad * 0.55, w - pad * 1.1, h - pad * 1.1);
  }

  ctx.textBaseline = "top";
  ctx.fillStyle = draft.textColor;

  const contentTop =
    draft.layout === "price-focus" ? Math.round(h * 0.12) : Math.round(h * (format.height > format.width ? 0.16 : 0.18));

  if (draft.shopName) {
    ctx.font = `600 ${Math.round(unit * 0.038)}px "Manrope", sans-serif`;
    ctx.fillStyle = draft.secondaryColor;
    ctx.fillText(draft.shopName, pad, pad);
  }

  let y = contentTop;
  ctx.fillStyle = draft.textColor;
  ctx.font = `700 ${Math.round(unit * (draft.layout === "price-focus" ? 0.07 : 0.082))}px "Sora", sans-serif`;
  for (const line of wrapLines(ctx, draft.productName || "Votre produit", w - pad * 2, 3)) {
    ctx.fillText(line, pad, y);
    y += Math.round(unit * 0.09);
  }

  if (draft.slogan) {
    ctx.font = `500 ${Math.round(unit * 0.036)}px "Manrope", sans-serif`;
    for (const line of wrapLines(ctx, draft.slogan, w - pad * 2, 3)) {
      ctx.fillText(line, pad, y);
      y += Math.round(unit * 0.046);
    }
  }

  if (draft.price || draft.promo) {
    const boxW = Math.round(Math.min(w * 0.46, unit * 0.52));
    const boxH = Math.round(unit * (draft.promo ? 0.16 : 0.12));
    const boxX = draft.layout === "editorial" ? pad : w - pad - boxW;
    const boxY = h - pad - boxH;
    ctx.fillStyle = draft.secondaryColor;
    roundRect(ctx, boxX, boxY, boxW, boxH, Math.round(unit * 0.02));
    ctx.fill();
    ctx.fillStyle = draft.primaryColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (draft.promo) {
      ctx.font = `700 ${Math.round(unit * 0.028)}px "Manrope", sans-serif`;
      ctx.fillText(draft.promo, boxX + boxW / 2, boxY + boxH * 0.32);
      ctx.font = `800 ${Math.round(unit * 0.05)}px "Sora", sans-serif`;
      ctx.fillText(draft.price || " ", boxX + boxW / 2, boxY + boxH * 0.68);
    } else {
      ctx.font = `800 ${Math.round(unit * 0.052)}px "Sora", sans-serif`;
      ctx.fillText(draft.price, boxX + boxW / 2, boxY + boxH / 2);
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
  }

  return canvas;
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Export PNG impossible.");
  return blob;
}
