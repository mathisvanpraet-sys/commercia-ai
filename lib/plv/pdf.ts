/**
 * Minimal single-page PDF embedding a JPEG at a physical page size (mm).
 * Browser-safe (no Node deps).
 */

function concatBytes(chunks: Uint8Array[]) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function textBytes(value: string) {
  const out = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i += 1) out[i] = value.charCodeAt(i) & 0xff;
  return out;
}

export function readJpegSize(bytes: Uint8Array) {
  let i = 2;
  while (i < bytes.length - 8) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = bytes[i + 1]!;
    if (marker === 0xc0 || marker === 0xc2) {
      return {
        height: (bytes[i + 5]! << 8) + bytes[i + 6]!,
        width: (bytes[i + 7]! << 8) + bytes[i + 8]!,
      };
    }
    const length = (bytes[i + 2]! << 8) + bytes[i + 3]!;
    i += 2 + length;
  }
  return { width: 1024, height: 1024 };
}

export function buildPrintPdf(input: {
  jpegBytes: Uint8Array;
  widthMm: number;
  heightMm: number;
  pixelWidth?: number;
  pixelHeight?: number;
}): Blob {
  const size = readJpegSize(input.jpegBytes);
  const pixelWidth = input.pixelWidth ?? size.width;
  const pixelHeight = input.pixelHeight ?? size.height;
  const widthPt = (input.widthMm * 72) / 25.4;
  const heightPt = (input.heightMm * 72) / 25.4;
  const content = `q ${widthPt.toFixed(2)} 0 0 ${heightPt.toFixed(2)} 0 0 cm /Im0 Do Q`;

  const encoder = (value: string) => textBytes(value);
  const parts: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  function push(chunk: Uint8Array) {
    parts.push(chunk);
    cursor += chunk.length;
  }

  function pushObj(body: string | Uint8Array[]) {
    offsets.push(cursor);
    if (typeof body === "string") {
      push(encoder(body));
      return;
    }
    for (const chunk of body) push(chunk);
  }

  push(encoder("%PDF-1.4\n"));
  pushObj("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n");
  pushObj("2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n");
  pushObj(
    `3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt.toFixed(2)} ${heightPt.toFixed(2)}] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >>endobj\n`,
  );
  pushObj(`4 0 obj<< /Length ${content.length} >>stream\n${content}\nendstream\nendobj\n`);
  pushObj([
    encoder(
      `5 0 obj<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${input.jpegBytes.length} >>stream\n`,
    ),
    input.jpegBytes,
    encoder("\nendstream\nendobj\n"),
  ]);

  const xrefStart = cursor;
  let xref = `xref\n0 6\n0000000000 65535 f \n`;
  for (let i = 1; i <= 5; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  push(encoder(xref));
  push(encoder(`trailer<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`));

  return new Blob([concatBytes(parts)], { type: "application/pdf" });
}
