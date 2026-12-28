import "server-only";
import { verificationSchema } from "./sets/purchased";
import { resolveComposition, wallSchema } from "./sets/line";
import { z } from "zod";
import { hmacHex, safeEqualStrings, verifyUploadToken } from "./auth";
import { createCrop } from "./crop";
import { ApiError } from "./http";

const dimension = z.number().int().positive();
const compositionSchema = z.strictObject({
  wall: wallSchema.optional(),
  width: dimension, height: dimension, widthMm: dimension, heightMm: dimension,
  crop: z.strictObject({
    version: z.literal(1), x: z.number(), y: z.number(), width: z.number(), height: z.number(),
  }),
});

export const orderItemSchema = z.strictObject({
  mouldingId: z.string().trim().min(1, "A bag item is missing its moulding."),
  sizeCode: z.string().trim().min(1, "A bag item is missing its size."),
  mode: z.enum(["framed", "empty"]),
  orientation: z.enum(["portrait", "landscape"]).default("portrait"),
  quantity: z.number().int().min(1).max(20).default(1),
  uploadId: z.string().trim().nullable().optional(),
  uploadToken: z.string().max(128).optional(),
  composition: compositionSchema.optional(),
  approval: z.strictObject({ approvedAt: z.iso.datetime(), signature: z.string().length(64) }).optional(),
});

type Line = z.infer<typeof orderItemSchema>;
const snapshotSchema = z.strictObject({
  hardware: verificationSchema.optional(),
  version: z.literal(1),
  composition: compositionSchema,
  pixels: z.strictObject({
    left: z.number().int().nonnegative(), top: z.number().int().nonnegative(),
    width: dimension, height: dimension,
  }),
  approvedAt: z.iso.datetime().nullable(),
});

export type PrintSnapshot = z.infer<typeof snapshotSchema>;

export function checkArtworkAccess(item: Line) {
  if (item.mode === "empty") {
    if (item.uploadId != null || item.uploadToken || item.composition || item.approval) {
      throw new ApiError("Empty frames cannot include a photograph or print approval.", 400);
    }
  } else if (!item.uploadId || !verifyUploadToken(item.uploadId, item.uploadToken ?? null)) {
    throw new ApiError("Unable to verify this photo. Upload it again in the Studio.", 403);
  }
}

// Only sign parsed fields in schema order. Neither credential goes into cropJson.
export function printSignature(item: Line, approvedAt: string) {
  return hmacHex("print-approval:v1:" + JSON.stringify([
    item.uploadId, item.mouldingId, item.sizeCode, item.orientation, item.composition, approvedAt,
  ]));
}

export function printSnapshot(
  item: Line,
  upload: { width: number; height: number },
  opening: { widthMm: number; heightMm: number },
): PrintSnapshot {
  const { width, height } = upload;
  const { widthMm, heightMm } = opening;
  const { composition, approval } = item;
  if (composition && (composition.width !== width || composition.height !== height ||
      composition.widthMm !== widthMm || composition.heightMm !== heightMm)) {
    throw new ApiError("The photo or print dimensions changed. Review the crop again.", 409);
  }
  // Existing bags may lack a crop. Until final review is required, preserve
  // their centered cover without claiming that the customer approved it.
  if (approval && (!composition ||
      !safeEqualStrings(approval.signature, printSignature(item, approval.approvedAt)))) {
    throw new ApiError("The print changed after approval. Review the crop again.", 409);
  }
  try {
    const crop = composition?.crop ?? createCrop(upload, opening);
    const saved = { width, height, widthMm, heightMm, crop, ...(composition?.wall ? { wall: composition.wall } : {}) };
    const { pixels } = resolveComposition(saved);
    return {
      version: 1,
      composition: saved,
      pixels,
      approvedAt: approval?.approvedAt ?? null,
    };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new ApiError("The crop does not fit this photo and print size. Adjust it again.", 422);
  }
}

export function readPrintSnapshot(value: unknown): PrintSnapshot | null {
  const result = snapshotSchema.safeParse(value);
  if (!result.success) return null;
  const { composition, pixels } = result.data;
  try {
    const actual = resolveComposition(composition).pixels;
    if (actual.left !== pixels.left || actual.top !== pixels.top ||
        actual.width !== pixels.width || actual.height !== pixels.height) return null;
    return result.data;
  } catch {
    return null;
  }
}
