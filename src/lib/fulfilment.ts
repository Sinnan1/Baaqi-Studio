import "server-only";
import type { Order, OrderItem } from "@prisma/client";
import { resolveComposition } from "./sets/line";
import sharp from "sharp";
import { z } from "zod";
import { resolvePrintCrop } from "./crop";
import { prisma } from "./db";
import { ApiError } from "./http";
import { readPrintSnapshot } from "./print-snapshot";
import { sandbox } from "./safepay";
import { putObject, readObjectBuffer } from "./storage";

const dimension = z.number().int().positive();
const partner = z.object({
  artworkId: z.string().min(1), width: dimension, height: dimension, widthMm: dimension, heightMm: dimension,
  fit: z.boolean(), crop: z.object({ version: z.literal(1), x: z.number(), y: z.number(),
    width: z.number(), height: z.number() }).nullable(),
});

export function printPlan(item: OrderItem) {
  if (item.mode !== "FRAMED_PRINT" || !item.sourcePhotoKey) return null;
  const direct = readPrintSnapshot(item.cropJson);
  const imported = partner.safeParse(item.cropJson);
  const data = item.printSource === "YARROW_IMPORT" ? imported.data :
    direct && { ...direct.composition, fit: direct.composition.wall?.fit ?? false,
      crop: direct.composition.wall?.fit ? null : direct.composition.crop, artworkId: null };
  if (!data || data.fit !== (data.crop === null)) return null;
  const { width, height, widthMm, heightMm, fit, artworkId } = data;
  if (item.dimensionsMm?.replace(/ mm$/, "") !== widthMm + " × " + heightMm) return null;
  try {
    const resolved = direct ? resolveComposition(direct.composition) : data.crop ? resolvePrintCrop(data, data, data.crop) : null;
    const ppi = resolved?.ppi ?? Math.max(width * 254 / (10 * widthMm), height * 254 / (10 * heightMm));
    const px = (mm: number) => Math.round(mm * 360 / 25.4);
    return { width, height, fit, artworkId, ppi, pixels: fit ? undefined : resolved?.pixels,
      borderMm: direct?.composition.wall?.border ?? 0,
      targetWidth: px(widthMm), targetHeight: px(heightMm) };
  } catch { return null; }
}

export function needsReview(item: OrderItem) {
  return item.mode === "FRAMED_PRINT" && !item.reviewedAt && ((printPlan(item)?.ppi ?? 0) < 150 ||
    (item.printSource !== "YARROW_IMPORT" && !readPrintSnapshot(item.cropJson)?.approvedAt));
}

type Job = Order & { items: OrderItem[] };
export function checkJob(order: Job, proof = false) {
  if (order.paymentProvider === sandbox || !order.paymentVerifiedAt ||
      !["PAID","PRINT_READY","IN_FRAMING","PACKED","DISPATCHED","DELIVERED"].includes(order.status)) {
    throw new ApiError("Only verified, non-sandbox orders can enter production.", 409);
  }
  if (!proof && (order.reviewRequired || order.items.some(needsReview))) {
    throw new ApiError("Clear every print review before producing this order.", 409);
  }
}

const next: Record<string, string> = {
  PAID: "PRINT_READY", PRINT_READY: "IN_FRAMING", IN_FRAMING: "PACKED",
  PACKED: "DISPATCHED", DISPATCHED: "DELIVERED",
};

export function checkTransition(order: Job, status: string, courier?: string, tracking?: string) {
  checkJob(order);
  if (next[order.status] !== status) throw new ApiError("Follow the production steps in order.", 409);
  if (status === "PRINT_READY" && order.items.some(i => i.mode === "FRAMED_PRINT" && !i.printFileKey)) {
    throw new ApiError("Prepare every print file first.", 409);
  }
  if (status === "IN_FRAMING" && order.items.some(i => !i.framesReceivedAt ||
      (i.mode === "FRAMED_PRINT" && !i.printedAt))) {
    throw new ApiError("Confirm all frames received and all photos printed.", 409);
  }
  if (status === "DISPATCHED" && (!courier?.trim() || !tracking?.trim())) {
    throw new ApiError("Courier and tracking number are required.", 409);
  }
}

export async function renderPrint(item: OrderItem, source: Buffer, proof: boolean) {
  const plan = printPlan(item);
  if (!plan) throw new ApiError("Missing or invalid saved print composition.", 409);
  const { width, height, pixels, targetWidth, targetHeight } = plan;
  if (targetWidth * targetHeight > 80000000) throw new ApiError("Print exceeds the output limit.", 422);
  const image = sharp(source, { limitInputPixels: 80000000 }).autoOrient();
  const meta = await image.metadata();
  const rotated = (meta.orientation ?? 1) >= 5;
  if (width !== (rotated ? meta.height : meta.width) || height !== (rotated ? meta.width : meta.height)) {
    throw new ApiError("Source dimensions changed. Check the original before printing.", 409);
  }
  if (pixels) image.extract(pixels);
  const scale = proof ? Math.min(1, 850 / Math.max(targetWidth, targetHeight)) : 1;
  const inset = Math.round(plan.borderMm * 360 / 25.4 * scale);
  const result = image.resize(Math.round(targetWidth * scale) - 2 * inset, Math.round(targetHeight * scale) - 2 * inset, {
    fit: plan.fit ? "contain" : "fill", background: "#ffffff",
  }).flatten({ background: "#ffffff" }).toColourspace("srgb");
  if (inset) result.extend({ top: inset, bottom: inset, left: inset, right: inset, background: "#ffffff" });
  if (proof) return result.jpeg({ quality: 82 }).toBuffer();
  return result.withIccProfile("srgb").withMetadata({ density: 360 }).png().toBuffer();
}

export async function orderPrint(orderId: string, itemId: string, proof: boolean) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw new ApiError("Order not found.", 404);
  checkJob(order, proof);
  const item = order.items.find(i => i.id === itemId);
  if (!item?.sourcePhotoKey || item.mode !== "FRAMED_PRINT") throw new ApiError("Print not found.", 404);
  const plan = printPlan(item);
  if (!plan) throw new ApiError("Missing or invalid saved print composition.", 409);
  if (plan.artworkId) {
    const art = await prisma.yarrowArtwork.findFirst({ where: { id: plan.artworkId,
      key: item.sourcePhotoKey, reservedAt: { not: null }, state: "READY" } });
    if (!art || !art.key.startsWith("private/yarrow/")) throw new ApiError("Original unavailable.", 409);
  } else if (!item.sourcePhotoKey.startsWith("uploads/")) throw new ApiError("Unknown source.", 409);
  const original = await readObjectBuffer(item.sourcePhotoKey);
  if (!original) throw new ApiError("Missing original.", 404);
  const bytes = await renderPrint(item, original, proof);
  const wall = readPrintSnapshot(item.cropJson)?.composition.wall;
  const label = wall ? "set-" + wall.id.slice(0, 6) + "-" + wall.slot + "-of-" + wall.count :
    order.items.findIndex(i => i.id === itemId) + 1;
  const filename = order.orderCode + "-" + label + "-" + item.id;
  if (!proof && !item.printFileKey) {
    const printFileKey = "private/prints/" + item.id + ".png";
    await putObject(printFileKey, bytes, "image/png");
    await prisma.orderItem.update({ where: { id: itemId }, data: { printFileKey } });
  }
  return { bytes, filename };
}
