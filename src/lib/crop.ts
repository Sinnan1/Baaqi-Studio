/** Fractions of the auto-oriented, stored artwork. Independent of the preview camera. */
export interface PrintCrop {
  version: 1;
  x: number;
  y: number;
  width: number;
  height: number;
}

type Artwork = { width: number; height: number };
type Opening = { widthMm: number; heightMm: number };
// Normalization and database JSON serialization can shift the final decimal.
// Treat a billionth of a source pixel as rounding noise at pixel boundaries.
const PIXEL_EPSILON = 1e-9;
const MIN_PIXEL_SPAN = 1 - PIXEL_EPSILON;
const roundPixel = (value: number) => Math.round(value + PIXEL_EPSILON);

/** A very wide upload may have only a few rows left after resizing. */
export function maxPhotoZoom(image: Artwork, print: Opening) {
  const cover = createCrop(image, print);
  const shortSide = Math.min(cover.width * image.width, cover.height * image.height);
  return Math.min(4, Math.floor(shortSide * 100) / 100);
}

function validateDimensions(image: Artwork, print: Opening) {
  if (![image.width, image.height].every(n => Number.isSafeInteger(n) && n > 0) ||
      ![print.widthMm, print.heightMm].every(n => Number.isFinite(n) && n > 0)) {
    throw new RangeError("Invalid artwork or print dimensions");
  }
}

/** Zoom 1 covers the opening. Keep the requested focal point centered where possible. */
export function createCrop(
  image: Artwork,
  print: Opening,
  { zoom = 1, focusX = 0.5, focusY = 0.5 }: { zoom?: number; focusX?: number; focusY?: number } = {},
): PrintCrop {
  validateDimensions(image, print);
  if (!Number.isFinite(zoom) || zoom < 1 ||
      ![focusX, focusY].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
    throw new RangeError("Invalid crop zoom or focal point");
  }
  const ratio = (print.widthMm * image.height) / (print.heightMm * image.width);
  const width = Math.min(1, ratio) / zoom;
  const height = Math.min(1, 1 / ratio) / zoom;
  if (width * image.width < MIN_PIXEL_SPAN || height * image.height < MIN_PIXEL_SPAN) {
    throw new RangeError("Crop is smaller than one source pixel");
  }
  return {
    version: 1,
    x: Math.max(0, Math.min(1 - width, focusX - width / 2)),
    y: Math.max(0, Math.min(1 - height, focusY - height / 2)),
    width,
    height,
  };
}

/** Use this same integer rectangle for canvas drawImage and Sharp extract. */
export function resolvePrintCrop(image: Artwork, print: Opening, crop = createCrop(image, print)) {
  validateDimensions(image, print);
  const { x, y, width, height } = crop;
  if (crop.version !== 1 || ![x, y, width, height].every(Number.isFinite) ||
      x < 0 || y < 0 || (x + width - 1) * image.width > PIXEL_EPSILON ||
      (y + height - 1) * image.height > PIXEL_EPSILON ||
      width * image.width < MIN_PIXEL_SPAN || height * image.height < MIN_PIXEL_SPAN) {
    throw new RangeError("Invalid crop bounds or version");
  }
  const sourceWidth = width * image.width;
  const sourceHeight = height * image.height;
  const aspect = (sourceWidth * print.heightMm) / (sourceHeight * print.widthMm);
  if (!Number.isFinite(aspect) || Math.abs(aspect - 1) > 1e-9) {
    throw new RangeError("Crop does not match the print opening");
  }

  // Round size separately from position so panning cannot gain or lose a pixel.
  const w = roundPixel(sourceWidth);
  const h = roundPixel(sourceHeight);
  const pixels = {
    left: Math.min(image.width - w, roundPixel(x * image.width)),
    top: Math.min(image.height - h, roundPixel(y * image.height)),
    width: w,
    height: h,
  };
  // Compare before display rounding. 254 tenths of a millimetre equal one inch.
  const ppi = Math.min(w * 254 / (print.widthMm * 10), h * 254 / (print.heightMm * 10));
  const quality = ppi < 150 ? "low" : ppi < 300 ? "good" : "high";
  return { pixels, ppi, quality } as const;
}
