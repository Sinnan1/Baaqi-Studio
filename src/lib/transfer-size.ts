export const PART = 3 * 1024 * 1024;

// Keep the entire image so crop coordinates and bleed remain valid.
export function printScale(width: number, height: number, mmW: number, mmH: number, fit: boolean, zoom = 1) {
  const ratio = (fit ? Math.min : Math.max)(mmW / width, mmH / height);
  return Math.min(1, ratio * 305 / 25.4 * (fit ? 1 : Math.max(1, zoom)));
}
