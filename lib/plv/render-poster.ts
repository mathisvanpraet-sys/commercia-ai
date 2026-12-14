import { resolveFontStack } from "./compositions.ts";
import type { PlvFormatSpec } from "./formats.ts";
import { buildPrintPdf } from "./pdf.ts";
import type { PlvLayout } from "./types.ts";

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
  showGrid?: boolean;
}): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = input.format.exportWidth;
  canvas.height = input.format.exportHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible.");

  const layout = input.layout;
  const fontStack = resolveFontStack(layout.fontId ?? "sora");
  const { width: w, height: h } = canvas;
  const safeX = (input.format.safeMm / input.format.widthMm) * w;
  const safeY = (input.format.safeMm / input.format.heightMm) * h;
  const gapScale = layout.contentGap ?? 1;
  const unit = Math.min(w, h);

  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, layout.primaryColor);
  gradient.addColorStop(1, layout.secondaryColor);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  if (input.backgroundUrl) {
    try {
      const bg = await loadImageElement(input.backgroundUrl);
      const scale = Math.max(w / bg.width, h / bg.height);
      const dw = bg.width * scale;
      const dh = bg.height * scale;
      ctx.drawImage(bg, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.fillStyle = "rgba(8,12,28,0.32)";
      ctx.fillRect(0, 0, w, h);
    } catch {
      // keep gradient
    }
  }

  if (layout.showFrame) {
    ctx.strokeStyle = layout.frameColor || layout.secondaryColor;
    ctx.lineWidth = Math.max(4, unit * 0.012);
    ctx.strokeRect(safeX * 0.55, safeY * 0.55, w - safeX * 1.1, h - safeY * 1.1);
  }

  if (layout.showShapeAccent) {
    ctx.fillStyle = hexToRgba(layout.secondaryColor, 0.35);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.58);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }

  const composition = layout.composition ?? "hero-center";
  const align = layout.contentAlign;
  const contentWidth = w - safeX * 2;
  const leftX = safeX;
  const centerX = w / 2;
  const textX = align === "left" ? leftX : align === "right" ? w - safeX : centerX;
  ctx.textAlign = align;
  ctx.textBaseline = "top";

  let cursorY = safeY + (layout.titleOffsetY / 100) * h;

  if (composition === "bottom-price") {
    cursorY = safeY * 1.2 + (layout.titleOffsetY / 100) * h;
  }
  if (composition === "top-banner") {
    cursorY = safeY * 0.7 + (layout.titleOffsetY / 100) * h;
  }

  if (layout.logoDataUrl) {
    try {
      const logo = await loadImageElement(layout.logoDataUrl);
      const logoH = Math.min(h * 0.09, 110);
      const logoW = (logo.width / logo.height) * logoH;
      const logoX = align === "left" ? leftX : align === "right" ? w - safeX - logoW : (w - logoW) / 2;
      ctx.drawImage(logo, logoX, cursorY, logoW, logoH);
      cursorY += logoH + h * 0.025 * gapScale;
    } catch {
      // ignore
    }
  }

  if (layout.showBadge && layout.badge) {
    const badgeY = cursorY + (layout.badgeOffsetY / 100) * h;
    ctx.font = `700 ${Math.round(Math.min(42, w * 0.045))}px ${fontStack}`;
    const badgeText = layout.badge;
    const padX = w * 0.028;
    const padY = h * 0.011;
    const metrics = ctx.measureText(badgeText);
    const bw = metrics.width + padX * 2;
    const bh = Math.round(Math.min(42, w * 0.045)) + padY * 2;
    const bx = align === "left" ? leftX : align === "right" ? w - safeX - bw : (w - bw) / 2;
    ctx.fillStyle = layout.secondaryColor;
    roundRect(ctx, bx, badgeY, bw, bh, bh / 2);
    ctx.fill();
    ctx.fillStyle = layout.primaryColor;
    ctx.fillText(
      badgeText,
      align === "left" ? bx + padX : align === "right" ? bx + bw - padX : bx + bw / 2,
      badgeY + padY,
    );
    cursorY = badgeY + bh + h * 0.03 * gapScale;
  }

  const panelPad = Math.max(22, w * 0.032);
  const titleSize = Math.round((layout.titleSize / 1080) * unit);
  const subtitleSize = Math.round(titleSize * 0.36);
  const panelW =
    composition === "split-promo" ? contentWidth * 0.58 : contentWidth;
  const panelX = composition === "split-promo" && align !== "right" ? leftX : safeX;

  ctx.font = `700 ${titleSize}px ${fontStack}`;
  const titleLines = wrapText(ctx, layout.title || " ", panelW - panelPad * 2, 3);
  ctx.font = `500 ${subtitleSize}px ${fontStack}`;
  const subtitleLines = layout.subtitle
    ? wrapText(ctx, layout.subtitle, panelW - panelPad * 2, 3)
    : [];
  const panelH =
    panelPad * 2 +
    titleLines.length * titleSize * 1.1 +
    (subtitleLines.length ? h * 0.018 + subtitleLines.length * subtitleSize * 1.22 : 0);

  ctx.fillStyle = hexToRgba(layout.primaryColor, layout.panelOpacity);
  roundRect(ctx, panelX, cursorY, panelW, panelH, Math.min(32, w * 0.028));
  ctx.fill();

  ctx.fillStyle = layout.accentColor;
  ctx.font = `700 ${titleSize}px ${fontStack}`;
  let textY = cursorY + panelPad;
  const localTextX =
    composition === "split-promo"
      ? panelX + (align === "center" ? panelW / 2 : align === "right" ? panelW - panelPad : panelPad)
      : textX;
  if (composition === "split-promo") {
    ctx.textAlign = align === "right" ? "right" : align === "center" ? "center" : "left";
  }
  for (const line of titleLines) {
    ctx.fillText(line, localTextX, textY);
    textY += titleSize * 1.1;
  }
  if (subtitleLines.length) {
    textY += h * 0.012;
    ctx.font = `500 ${subtitleSize}px ${fontStack}`;
    ctx.fillStyle = hexToRgba(layout.accentColor, 0.9);
    for (const line of subtitleLines) {
      ctx.fillText(line, localTextX, textY);
      textY += subtitleSize * 1.22;
    }
  }
  ctx.textAlign = align;
  cursorY += panelH + h * 0.035 * gapScale;

  if (layout.showPricePanel && (layout.pricePromo || layout.priceOriginal)) {
    const priceSize = Math.round((layout.priceSize / 1080) * unit);
    const boxH = priceSize * (layout.showOriginalPrice && layout.priceOriginal && layout.pricePromo ? 1.85 : 1.45);
    const boxW = Math.min(
      composition === "split-promo" ? contentWidth * 0.38 : contentWidth,
      Math.max(w * 0.4, priceSize * 3.8),
    );
    let boxX = align === "left" ? leftX : align === "right" ? w - safeX - boxW : (w - boxW) / 2;
    if (composition === "split-promo") {
      boxX = w - safeX - boxW;
    }
    let boxY = cursorY + (layout.priceOffsetY / 100) * h;
    if (composition === "bottom-price") {
      boxY = Math.max(boxY, h - safeY - boxH - h * 0.08);
    }

    ctx.fillStyle = hexToRgba(layout.secondaryColor, 0.96);
    roundRect(ctx, boxX, boxY, boxW, boxH, Math.min(26, w * 0.022));
    ctx.fill();

    ctx.textAlign = "center";
    const ox = boxX + boxW / 2;
    if (layout.showOriginalPrice && layout.priceOriginal && layout.pricePromo) {
      ctx.font = `600 ${Math.round(priceSize * 0.4)}px ${fontStack}`;
      ctx.fillStyle = hexToRgba(layout.primaryColor, 0.72);
      ctx.fillText(layout.priceOriginal, ox, boxY + boxH * 0.16);
      const strikeW = ctx.measureText(layout.priceOriginal).width;
      ctx.strokeStyle = hexToRgba(layout.primaryColor, 0.72);
      ctx.lineWidth = Math.max(2, priceSize * 0.035);
      ctx.beginPath();
      ctx.moveTo(ox - strikeW / 2, boxY + boxH * 0.16 + priceSize * 0.2);
      ctx.lineTo(ox + strikeW / 2, boxY + boxH * 0.16 + priceSize * 0.2);
      ctx.stroke();
      ctx.font = `800 ${priceSize}px ${fontStack}`;
      ctx.fillStyle = layout.primaryColor;
      ctx.fillText(layout.pricePromo, ox, boxY + boxH * 0.42);
    } else {
      ctx.font = `800 ${priceSize}px ${fontStack}`;
      ctx.fillStyle = layout.primaryColor;
      ctx.fillText(layout.pricePromo || layout.priceOriginal, ox, boxY + boxH * 0.28);
    }
    ctx.textAlign = align;
    cursorY = boxY + boxH + h * 0.03 * gapScale;
  }

  if (layout.footer) {
    ctx.font = `600 ${Math.round(Math.min(32, w * 0.03))}px ${fontStack}`;
    ctx.fillStyle = layout.accentColor;
    const lines = wrapText(ctx, layout.footer, contentWidth, 3);
    for (const line of lines) {
      ctx.fillText(line, textX, Math.min(cursorY, h - safeY - unit * 0.08));
      cursorY += Math.round(Math.min(32, w * 0.03)) * 1.28;
    }
  }

  if (layout.storeName) {
    ctx.font = `700 ${Math.round(Math.min(34, w * 0.032))}px ${fontStack}`;
    ctx.fillStyle = layout.secondaryColor;
    ctx.fillText(layout.storeName, textX, h - safeY - Math.round(Math.min(34, w * 0.032)));
  }

  if (input.showGrid) {
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += Math.round(w / 12)) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += Math.round(h / 12)) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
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

/** Approx. export DPI from mm + pixel size (informational, not a print guarantee). */
export function estimateExportDpi(format: PlvFormatSpec) {
  const dpiW = format.exportWidth / (format.widthMm / 25.4);
  const dpiH = format.exportHeight / (format.heightMm / 25.4);
  return Math.round(Math.min(dpiW, dpiH));
}
