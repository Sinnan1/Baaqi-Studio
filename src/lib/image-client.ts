// ---------------------------------------------------------------------------
// Client-side Canvas utilities for rail sprite preparation in Admin.
// 1. Edge flood-fill white background remover (tight tolerance) + auto-trim
//    of fully transparent top & bottom rows so FrameCanvas miters fill 100%.
// 2. Dominant non-transparent color extraction for Accent Hex auto-fill.
// ---------------------------------------------------------------------------

export interface ProcessedRailResult {
  file: File;
  removedBackground: boolean;
  trimmedRows: number;
  width: number;
  height: number;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function isNearWhite(r: number, g: number, b: number, a: number): boolean {
  if (a < 10) return false;
  // Tight tolerance so pale/white mouldings (e.g. Filigree Bevel) are preserved.
  const minC = Math.min(r, g, b);
  const maxC = Math.max(r, g, b);
  return minC >= 242 && maxC - minC <= 12;
}

/**
 * Flood-fill connected near-white background pixels starting from the top and
 * bottom edges, convert them to alpha=0, and auto-trim fully transparent top
 * and bottom rows so the rail sprite fills 100% of its height.
 */
export async function processRailWhiteBackground(
  source: File
): Promise<ProcessedRailResult> {
  const img = await loadImageFromFile(source);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) {
    return {
      file: source,
      removedBackground: false,
      trimmedRows: 0,
      width: w,
      height: h,
    };
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      file: source,
      removedBackground: false,
      trimmedRows: 0,
      width: w,
      height: h,
    };
  }

  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Flood-fill from top (y=0) and bottom (y=h-1) border pixels only.
  const visited = new Uint8Array(w * h);
  const stack: number[] = [];

  const pushIfBg = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const o = idx * 4;
    if (isNearWhite(d[o], d[o + 1], d[o + 2], d[o + 3])) {
      visited[idx] = 1;
      stack.push(idx);
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }

  let removed = 0;
  while (stack.length > 0) {
    const idx = stack.pop()!;
    const o = idx * 4;
    d[o + 3] = 0;
    removed += 1;

    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x < w - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < h - 1) pushIfBg(x, y + 1);
  }

  ctx.putImageData(imgData, 0, 0);

  // Auto-trim fully transparent top and bottom rows so FrameCanvas miters cleanly.
  let top = 0;
  let bottom = h - 1;
  const rowHasOpaque = (y: number): boolean => {
    const rowStart = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (d[rowStart + x * 4 + 3] > 16) return true;
    }
    return false;
  };

  while (top < h && !rowHasOpaque(top)) top += 1;
  while (bottom > top && !rowHasOpaque(bottom)) bottom -= 1;

  const trimmedRows = top + (h - 1 - bottom);
  if (removed === 0 && trimmedRows === 0) {
    return {
      file: source,
      removedBackground: false,
      trimmedRows: 0,
      width: w,
      height: h,
    };
  }

  const outH = Math.max(1, bottom - top + 1);
  // Guard against accidentally eating almost the entire image.
  if (outH < Math.max(8, Math.floor(h * 0.15))) {
    return {
      file: source,
      removedBackground: false,
      trimmedRows: 0,
      width: w,
      height: h,
    };
  }

  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) {
    return {
      file: source,
      removedBackground: false,
      trimmedRows: 0,
      width: w,
      height: h,
    };
  }
  outCtx.drawImage(canvas, 0, top, w, outH, 0, 0, w, outH);

  const blob = await new Promise<Blob | null>((resolve) =>
    outCanvas.toBlob((b) => resolve(b), "image/png")
  );
  if (!blob) {
    return {
      file: source,
      removedBackground: false,
      trimmedRows: 0,
      width: w,
      height: h,
    };
  }

  const baseName = source.name.replace(/\.[^.]+$/, "") || "rail";
  const cleanedFile = new File([blob], `${baseName}.png`, {
    type: "image/png",
  });
  return {
    file: cleanedFile,
    removedBackground: removed > 0,
    trimmedRows,
    width: w,
    height: outH,
  };
}

/**
 * Extract a dominant representative hex colour from non-transparent pixels
 * of a rail image file using coarse RGB bucketing.
 */
export async function extractDominantHex(source: File): Promise<string | null> {
  try {
    const img = await loadImageFromFile(source);
    const maxSample = 96;
    const scale = Math.min(1, maxSample / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const sw = Math.max(1, Math.round(img.naturalWidth * scale));
    const sh = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, sw, sh);
    const { data } = ctx.getImageData(0, 0, sw, sh);

    const buckets = new Map<
      number,
      { count: number; r: number; g: number; b: number }
    >();
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Quantize into 16-level buckets to find the dominant tone smoothly.
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const entry = buckets.get(key);
      if (entry) {
        entry.count += 1;
        entry.r += r;
        entry.g += g;
        entry.b += b;
      } else {
        buckets.set(key, { count: 1, r, g, b });
      }
    }

    let best: { count: number; r: number; g: number; b: number } | null = null;
    for (const entry of buckets.values()) {
      if (!best || entry.count > best.count) best = entry;
    }
    if (!best || best.count === 0) return null;

    const toHex = (n: number) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, "0");
    return `#${toHex(best.r / best.count)}${toHex(best.g / best.count)}${toHex(best.b / best.count)}`;
  } catch {
    return null;
  }
}
