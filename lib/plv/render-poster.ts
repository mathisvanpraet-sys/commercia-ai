import type { PlvFormatSpec } from "./formats.ts";
import type { PlvLayout } from "./types.ts";
import { buildPrintPdf } from "./pdf.ts";

function wrapText(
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
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1] ?? "";
    if (last.length > 3) lines[maxLines - 1] = `${last.slice(0, Math.max(0, last.length - 1))}…`;
  }
  return lines;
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

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Impossible de charger le fond."));
    image.src = src;
  });
}

export async function renderPlvPoster(input: {
  format: PlvFormatSpec;
  layout: PlvLayout;
  backgroundUrl?: string | null;
  showGuides?: boolean;
}): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = input.format.exportWidth;
  canvas.height = input.format.exportHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible.");

  const { width: w, height: h } = canvas;
  const safeX = (input.format.safeMm / input.format.widthMm) * w;
  const safeY = (input.format.safeMm / input.format.heightMm) * h;

  // Fallback gradient if no AI background yet
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, input.layout.primaryColor);
  gradient.addColorStop(1, input.layout.secondaryColor);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  if (input.backgroundUrl) {
    try {
      const bg = await loadImageElement(input.backgroundUrl);
      const scale = Math.max(w / bg.width, h / bg.height);
      const dw = bg.width * scale;
      const dh = bg.height * scale;
      ctx.drawImage(bg, (w - dw) / 2, (h - dh) / 2, dw, dh);
      // subtle darken for text contrast
      ctx.fillStyle = "rgba(8,12,28,0.28)";
      ctx.fillRect(0, 0, w, h);
    } catch {
      // keep gradient fallback
    }
  }

  const align = input.layout.contentAlign;
  const contentWidth = w - safeX * 2;
  const centerX = w / 2;
  const leftX = safeX;
  const textX = align === "left" ? leftX : align === "right" ? w - safeX : centerX;
  ctx.textAlign = align;
  ctx.textBaseline = "top";

  let cursorY = safeY;

  if (input.layout.logoDataUrl) {
    try {
      const logo = await loadImageElement(input.layout.logoDataUrl);
      const logoH = Math.min(h * 0.1, 120);
      const logoW = (logo.width / logo.height) * logoH;
      const logoX = align === "left" ? leftX : align === "right" ? w - safeX - logoW : (w - logoW) / 2;
      ctx.drawImage(logo, logoX, cursorY, logoW, logoH);
      cursorY += logoH + h * 0.03;
    } catch {
      // ignore broken logo
    }
  }

  if (input.layout.showBadge && input.layout.badge) {
    ctx.font = `700 ${Math.round(Math.min(42, w * 0.045))}px Sora, Manrope, sans-serif`;
    const badgeText = input.layout.badge;
    const padX = w * 0.03;
    const padY = h * 0.012;
    const metrics = ctx.measureText(badgeText);
    const bw = metrics.width + padX * 2;
    const bh = Math.round(Math.min(42, w * 0.045)) + padY * 2;
    const bx = align === "left" ? leftX : align === "right" ? w - safeX - bw : (w - bw) / 2;
    ctx.fillStyle = input.layout.secondaryColor;
    roundRect(ctx, bx, cursorY, bw, bh, bh / 2);
    ctx.fill();
    ctx.fillStyle = input.layout.primaryColor;
    ctx.fillText(badgeText, align === "left" ? bx + padX : align === "right" ? bx + bw - padX : bx + bw / 2, cursorY + padY);
    cursorY += bh + h * 0.035;
  }

  // Title panel
  const panelPad = Math.max(24, w * 0.035);
  const panelX = safeX;
  const panelW = contentWidth;
  const titleSize = Math.round((input.layout.titleSize / 1080) * Math.min(w, h));
  const subtitleSize = Math.round(titleSize * 0.38);
  ctx.font = `700 ${titleSize}px Sora, Manrope, sans-serif`;
  const titleLines = wrapText(ctx, input.layout.title || " ", panelW - panelPad * 2, 3);
  ctx.font = `500 ${subtitleSize}px Manrope, sans-serif`;
  const subtitleLines = input.layout.subtitle
    ? wrapText(ctx, input.layout.subtitle, panelW - panelPad * 2, 3)
    : [];
  const panelH =
    panelPad * 2 +
    titleLines.length * titleSize * 1.12 +
    (subtitleLines.length ? h * 0.02 + subtitleLines.length * subtitleSize * 1.25 : 0);

  ctx.fillStyle = hexToRgba(input.layout.primaryColor, input.layout.panelOpacity);
  roundRect(ctx, panelX, cursorY, panelW, panelH, Math.min(36, w * 0.03));
  ctx.fill();

  ctx.fillStyle = input.layout.accentColor;
  ctx.font = `700 ${titleSize}px Sora, Manrope, sans-serif`;
  let textY = cursorY + panelPad;
  for (const line of titleLines) {
    ctx.fillText(line, textX, textY);
    textY += titleSize * 1.12;
  }
  if (subtitleLines.length) {
    textY += h * 0.015;
    ctx.font = `500 ${subtitleSize}px Manrope, sans-serif`;
    ctx.fillStyle = hexToRgba(input.layout.accentColor, 0.88);
    for (const line of subtitleLines) {
      ctx.fillText(line, textX, textY);
      textY += subtitleSize * 1.25;
    }
  }
  cursorY += panelH + h * 0.04;

  if (input.layout.showPricePanel && (input.layout.pricePromo || input.layout.priceOriginal)) {
    const priceSize = Math.round((input.layout.priceSize / 1080) * Math.min(w, h));
    const boxH = priceSize * 1.8;
    const boxW = Math.min(panelW, Math.max(w * 0.42, priceSize * 4));
    const boxX = align === "left" ? leftX : align === "right" ? w - safeX - boxW : (w - boxW) / 2;
    ctx.fillStyle = hexToRgba(input.layout.secondaryColor, 0.95);
    roundRect(ctx, boxX, cursorY, boxW, boxH, Math.min(28, w * 0.025));
    ctx.fill();

    if (input.layout.priceOriginal && input.layout.pricePromo) {
      ctx.font = `600 ${Math.round(priceSize * 0.42)}px Manrope, sans-serif`;
      ctx.fillStyle = hexToRgba(input.layout.primaryColor, 0.7);
      ctx.textAlign = "center";
      const ox = boxX + boxW / 2;
      ctx.fillText(input.layout.priceOriginal, ox, cursorY + boxH * 0.18);
      // strike
      const strikeW = ctx.measureText(input.layout.priceOriginal).width;
      ctx.strokeStyle = hexToRgba(input.layout.primaryColor, 0.7);
      ctx.lineWidth = Math.max(2, priceSize * 0.04);
      ctx.beginPath();
      ctx.moveTo(ox - strikeW / 2, cursorY + boxH * 0.18 + priceSize * 0.22);
      ctx.lineTo(ox + strikeW / 2, cursorY + boxH * 0.18 + priceSize * 0.22);
      ctx.stroke();
      ctx.font = `800 ${priceSize}px Sora, Manrope, sans-serif`;
      ctx.fillStyle = input.layout.primaryColor;
      ctx.fillText(input.layout.pricePromo, ox, cursorY + boxH * 0.42);
    } else {
      ctx.font = `800 ${priceSize}px Sora, Manrope, sans-serif`;
      ctx.fillStyle = input.layout.primaryColor;
      ctx.textAlign = "center";
      ctx.fillText(
        input.layout.pricePromo || input.layout.priceOriginal,
        boxX + boxW / 2,
        cursorY + boxH * 0.28,
      );
    }
    ctx.textAlign = align;
    cursorY += boxH + h * 0.035;
  }

  if (input.layout.footer) {
    ctx.font = `600 ${Math.round(Math.min(34, w * 0.032))}px Manrope, sans-serif`;
    ctx.fillStyle = input.layout.accentColor;
    const lines = wrapText(ctx, input.layout.footer, contentWidth, 2);
    for (const line of lines) {
      ctx.fillText(line, textX, cursorY);
      cursorY += Math.round(Math.min(34, w * 0.032)) * 1.3;
    }
  }

  if (input.layout.storeName) {
    ctx.font = `700 ${Math.round(Math.min(36, w * 0.034))}px Sora, Manrope, sans-serif`;
    ctx.fillStyle = input.layout.secondaryColor;
    ctx.fillText(input.layout.storeName, textX, h - safeY - Math.round(Math.min(36, w * 0.034)));
  }

  if (input.showGuides && input.format.category === "print") {
    const bleedX = (input.format.bleedMm / input.format.widthMm) * w;
    const bleedY = (input.format.bleedMm / input.format.heightMm) * h;
    ctx.strokeStyle = "rgba(56,189,248,0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(bleedX, bleedY, w - bleedX * 2, h - bleedY * 2);
    ctx.strokeStyle = "rgba(251,146,60,0.7)";
    ctx.strokeRect(safeX, safeY, w - safeX * 2, h - safeY * 2);
    ctx.setLineDash([]);
  }

  return canvas;
}

function hexToRgba(hex: string, alpha: number) {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const int = Number.parseInt(full, 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: "image/png" | "image/jpeg",
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("Export image impossible."));
        else resolve(blob);
      },
      type,
      quality,
    );
  });
}

export async function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function exportPlvPdf(input: {
  canvas: HTMLCanvasElement;
  format: PlvFormatSpec;
  filename: string;
}) {
  const jpeg = await canvasToBlob(input.canvas, "image/jpeg", 0.93);
  const buffer = new Uint8Array(await jpeg.arrayBuffer());
  const pdf = buildPrintPdf({
    jpegBytes: buffer,
    widthMm: input.format.widthMm,
    heightMm: input.format.heightMm,
    pixelWidth: input.canvas.width,
    pixelHeight: input.canvas.height,
  });
  await downloadBlob(pdf, input.filename.endsWith(".pdf") ? input.filename : `${input.filename}.pdf`);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Lecture fichier impossible."));
    reader.readAsDataURL(blob);
  });
}
