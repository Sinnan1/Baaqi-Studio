import { PHOTO_MAX_BYTES } from "../photo-limit";
import { loadImage } from "./render";

export type Photo = ReturnType<typeof analyze> & { src: string; file?: File; thumb?: string; fingerprint?: string; receipt?: import("../photo-transfer").PhotoReceipt };

export function analyze(pixels: Uint8ClampedArray, width: number, height: number) {
  let light = 0, squares = 0, warmth = 0, saturation = 0;
  const count = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i] / 255, g = pixels[i + 1] / 255, b = pixels[i + 2] / 255;
    const y = .213 * r + .715 * g + .072 * b;
    light += y;
    squares += y * y;
    warmth += r - b;
    saturation += Math.max(r, g, b) - Math.min(r, g, b);
  }
  light /= count;
  const contrast = Math.sqrt(Math.max(0, squares / count - light * light));
  return { width, height, light, contrast, warmth: warmth / count, saturation: saturation / count };
}

// Decode one original at a time and retain the File handle for higher-resolution crops.
export async function readPhoto(file: File): Promise<Photo> {
  if (file.size > PHOTO_MAX_BYTES) throw Error("Each photo must be 30 MB or smaller.");
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error("Choose JPG, PNG or WebP photos.");
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url).catch(() => { throw Error("One photo could not be opened. Try another copy."); });
    const { naturalWidth: width, naturalHeight: height } = image;
    if (width * height > 80_000_000 || Math.min(width, height) < 200)
      throw Error("Choose photos up to 80 megapixels and at least 200 pixels on each side.");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const scale = Math.min(1, 1000 / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL("image/jpeg", .9);
    const tiny = document.createElement("canvas");
    tiny.width = Math.round(canvas.width * 144 / Math.max(canvas.width, canvas.height));
    tiny.height = Math.round(canvas.height * 144 / Math.max(canvas.width, canvas.height));
    tiny.getContext("2d")!.drawImage(canvas, 0, 0, tiny.width, tiny.height);
    const thumb = tiny.toDataURL("image/jpeg", .75);
    ctx.drawImage(canvas, 0, 0, 96, 96);
    return { src, file, thumb, fingerprint: crypto.randomUUID(), ...analyze(ctx.getImageData(0, 0, 96, 96).data, width, height) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
