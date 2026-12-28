import { PHOTO_MAX_BYTES } from "@/lib/photo-limit";
import sharp from "sharp";

export class ImageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageValidationError";
  }
}

export interface ProcessedImage {
  buffer: Buffer;
  mime: string;
  ext: string;
  width: number;
  height: number;
}

const ARTWORK_MAX_BYTES = 15 * 1024 * 1024;
const PROOF_MAX_BYTES = 10 * 1024 * 1024;
const FRAME_ASSET_MAX_BYTES = 20 * 1024 * 1024;

type AllowedFormat = "jpeg" | "png" | "webp" | "avif";

function assertBufferSize(buffer: Buffer, maxBytes: number, label: string) {
  if (!buffer.length) throw new ImageValidationError(`${label} is empty.`);
  if (buffer.length > maxBytes) {
    const mb = (maxBytes / (1024 * 1024)).toFixed(0);
    throw new ImageValidationError(`${label} is larger than ${mb} MB.`);
  }
}

async function readMetadata(buffer: Buffer) {
  try {
    const meta = await sharp(buffer, { limitInputPixels: 80_000_000 }).metadata();
    const format = meta.format as string | undefined;
    if (!format || !["jpeg", "png", "webp", "avif"].includes(format)) {
      throw new ImageValidationError(
        "Unsupported image format. Use JPG, PNG, WebP or AVIF."
      );
    }
    if (!meta.width || !meta.height) {
      throw new ImageValidationError("Could not read the image dimensions.");
    }
    return { meta, format: format as AllowedFormat };
  } catch (error) {
    if (error instanceof ImageValidationError) throw error;
    throw new ImageValidationError("This file is not a readable image.");
  }
}

export async function processArtworkUpload(buffer: Buffer): Promise<ProcessedImage & { thumbnail: Buffer }> {
  assertBufferSize(buffer, PHOTO_MAX_BYTES, "Photo");
  const { meta, format } = await readMetadata(buffer);
  if (meta.width! < 200 || meta.height! < 200) {
    throw new ImageValidationError("Photo is too small (minimum 200 px on the short edge).");
  }

  const pipeline = sharp(buffer, { limitInputPixels: 80_000_000 })
    .rotate();

  const thumbnail = await pipeline.clone()
    .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();

  const keepPng = (format === "png" || format === "webp") && meta.hasAlpha;

  if (keepPng) {
    const out = await pipeline
      .png({ compressionLevel: 9, palette: false })
      .toBuffer({ resolveWithObject: true });
    return {
      thumbnail,
      buffer: out.data,
      mime: "image/png",
      ext: "png",
      width: out.info.width,
      height: out.info.height,
    };
  }

  const out = await pipeline
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return {
    thumbnail,
    buffer: out.data,
    mime: "image/jpeg",
    ext: "jpg",
    width: out.info.width,
    height: out.info.height,
  };
}

/** Sample artwork shown on the storefront / studio (max 1800 px long edge). */
export async function processSampleArtwork(buffer: Buffer): Promise<ProcessedImage> {
  assertBufferSize(buffer, ARTWORK_MAX_BYTES, "Sample artwork");
  const { meta } = await readMetadata(buffer);
  if (meta.width! < 400 || meta.height! < 400) {
    throw new ImageValidationError(
      "Sample artwork must be at least 400 px on the short edge."
    );
  }
  const out = await sharp(buffer, { limitInputPixels: 80_000_000 })
    .rotate()
    .resize({
      width: 1800,
      height: 1800,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return {
    buffer: out.data,
    mime: "image/jpeg",
    ext: "jpg",
    width: out.info.width,
    height: out.info.height,
  };
}

export async function processPaymentProof(buffer: Buffer): Promise<ProcessedImage> {
  assertBufferSize(buffer, PROOF_MAX_BYTES, "Payment screenshot");
  await readMetadata(buffer);
  const out = await sharp(buffer, { limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return {
    buffer: out.data,
    mime: "image/jpeg",
    ext: "jpg",
    width: out.info.width,
    height: out.info.height,
  };
}

export type FrameAssetKind = "rail" | "depth" | "corner";

async function trimStripMargins(
  buffer: Buffer,
  background: { r: number; g: number; b: number }
): Promise<Buffer> {
  const trimmed = await sharp(buffer, { limitInputPixels: 80_000_000 })
    .trim({ background, threshold: 18 })
    .toBuffer({ resolveWithObject: true });

  // Shave 2px off top & bottom to remove anti-aliased white/black fringe
  if (trimmed.info.height > 20) {
    return sharp(trimmed.data)
      .extract({
        left: 0,
        top: 2,
        width: trimmed.info.width,
        height: trimmed.info.height - 4,
      })
      .toBuffer();
  }
  return trimmed.data;
}

export async function processFrameAsset(
  kind: FrameAssetKind,
  buffer: Buffer
): Promise<ProcessedImage> {
  assertBufferSize(buffer, FRAME_ASSET_MAX_BYTES, "Frame image");
  const { meta } = await readMetadata(buffer);
  const width = meta.width!;
  const height = meta.height!;

  if (kind === "rail") {
    const ratio = width / height;
    if (width < 600) {
      throw new ImageValidationError(
        "Rail sprite must be at least 600 px wide (recommended 2000 px)."
      );
    }
    if (ratio < 2.2 || ratio > 16) {
      throw new ImageValidationError(
        "Rail sprite must be a horizontal strip (width at least 2.2× its height)."
      );
    }
    const stripped = await trimStripMargins(buffer, { r: 255, g: 255, b: 255 });
    const out = await sharp(stripped, { limitInputPixels: 80_000_000 })
      .resize({ width: 2000, withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: out.data,
      mime: "image/png",
      ext: "png",
      width: out.info.width,
      height: out.info.height,
    };
  }

  if (kind === "depth") {
    const ratio = width / height;
    if (ratio < 2 || ratio > 18) {
      throw new ImageValidationError(
        "Depth map must match the horizontal rail strip proportions."
      );
    }
    const stripped = await trimStripMargins(buffer, { r: 0, g: 0, b: 0 });
    const out = await sharp(stripped, { limitInputPixels: 80_000_000 })
      .resize({ width: 2000, withoutEnlargement: true })
      .grayscale()
      .png({ compressionLevel: 9 })
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: out.data,
      mime: "image/png",
      ext: "png",
      width: out.info.width,
      height: out.info.height,
    };
  }

  // corner
  const ratio = width / height;
  if (ratio < 0.7 || ratio > 1.4) {
    throw new ImageValidationError(
      "Corner sprite should be roughly square (e.g. 1600 × 1600 px)."
    );
  }
  const out = await sharp(buffer, { limitInputPixels: 80_000_000 })
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });
  return {
    buffer: out.data,
    mime: "image/png",
    ext: "png",
    width: out.info.width,
    height: out.info.height,
  };
}
