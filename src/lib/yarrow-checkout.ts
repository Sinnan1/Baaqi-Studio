import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./db";
import { ApiError } from "./http";
import { generateOrderCode } from "./orders";
import { mapMouldingToSkin } from "./catalog";
import { getSkinSizePrice, isSizeInStockForSkin } from "./frames";
import { shippingRates, shippingTierForCity } from "./payments";
import { createCrop, resolvePrintCrop } from "./crop";
import { configured, sandbox, preparePayment, sandboxSession } from "./safepay";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const key = z.string().uuid();
const text = z.string().trim().min(2).max(120);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const line = z.object({
  artworkId: text, reference: digest, mouldingId: text, sizeId: text,
  quantity: z.number().int().min(1).max(10),
  landscape: z.boolean(), fit: z.boolean(), zoom: z.number().min(1).max(3),
  x: z.number().min(0).max(100), y: z.number().min(0).max(100),
});
const checkout = z.object({
  action: z.enum(["quote", "pay"]), key, quote: digest.optional(),
  delivery: z.object({ name: text, email: z.string().trim().email().max(254),
    phone: z.string().trim().regex(/^(?:\+92|0)3\d{9}$/), city: text,
    address: z.string().trim().min(8).max(300) }),
  items: z.array(line).min(1).max(20),
});
const status = z.object({ action: z.enum(["status","card"]), key });
type Checkout = z.infer<typeof checkout>;
const changed = () => new ApiError("Your selection changed or expired. Review the prints again.", 409);

async function price(tx: Prisma.TransactionClient, input: Checkout) {
  const { items, delivery } = input;
  const [profiles, sizes, originals] = await Promise.all([
    tx.frameMoulding.findMany({ where: { id: { in: items.map(i => i.mouldingId) }, isActive: true },
      include: { family: true, sizeRules: true } }),
    tx.frameSize.findMany({ where: { id: { in: items.map(i => i.sizeId) }, isActive: true } }),
    tx.yarrowArtwork.findMany({ where: { id: { in: items.map(i => i.artworkId) },
      state: "READY", reservedAt: null, expiresAt: { gt: new Date() } } }),
  ]);
  const lines = items.map(item => {
    const art = originals.find(o => o.id === item.artworkId && o.reference === item.reference);
    const size = sizes.find(s => s.id === item.sizeId);
    const profile = profiles.find(s => s.id === item.mouldingId);
    if (!art || !size || !profile) throw changed();
    const skin = mapMouldingToSkin(profile, profile.family, sizes);
    if (!skin || !isSizeInStockForSkin(skin, size.code)) throw changed();
    const unitPricePkr = getSkinSizePrice(skin, size, "framed");
    if (unitPricePkr <= 0) throw changed();
    const widthMm = item.landscape ? size.innerHeightMm : size.innerWidthMm;
    const heightMm = item.landscape ? size.innerWidthMm : size.innerHeightMm;
    const opening = { widthMm, heightMm };
    const crop = item.fit ? null : createCrop(art, opening,
      { zoom: item.zoom, focusX: item.x / 100, focusY: item.y / 100 });
    // Fit uses only the portion occupied by the photo, excluding white borders.
    const ppi = crop ? resolvePrintCrop(art, opening, crop).ppi :
      Math.max(art.width * 254 / (widthMm * 10), art.height * 254 / (heightMm * 10));
    if (ppi < 100) throw new ApiError("Print below 100 PPI. Zoom out or choose a smaller print.", 422);
    return {
      mouldingId: profile.id, sizeId: size.id, quantity: item.quantity, unitPricePkr,
      mouldingName: profile.name, finishTag: profile.finishTag, sizeCode: size.code, sizeLabel: size.label,
      mode: "FRAMED_PRINT" as const, printSource: "YARROW_IMPORT" as const, sourcePhotoKey: art.key,
      orientation: item.landscape ? "landscape" : "portrait", dimensionsMm: widthMm + " × " + heightMm,
      cropJson: { artworkId: art.id, width: art.width, height: art.height, widthMm, heightMm,
        fit: item.fit, crop: crop && { ...crop }, ppi, review: ppi < 150 },
    };
  });
  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPricePkr, 0);
  const tier = shippingTierForCity(delivery.city);
  const shipping = shippingRates()[tier];
  const total = subtotal + shipping;
  const review = lines.some(l => l.cropJson.review);
  const quote = hash(JSON.stringify([input.key, delivery, lines, shipping]));
  return { lines, tier, summary: { quote, subtotal, shipping, total, review,
    costs: lines.map(l => l.unitPricePkr), flagged: lines.map(l => l.cropJson.review) } };
}

export async function partnerCheckout(raw: unknown, origin: string) {
  const input = z.union([status, checkout]).parse(raw);
  const partnerCheckoutHash = hash(input.key);
  const existing = await prisma.order.findUnique({ where: { partnerCheckoutHash } });
  if (existing) {
    if (input.action === "pay" && input.quote !== existing.partnerQuoteHash) throw changed();
    if (existing.paymentProvider !== sandbox && input.action !== "status") throw changed();
    const payment = existing.paymentProvider !== sandbox
      ? { paid: Boolean(existing.paymentVerifiedAt) }
      : await sandboxSession(existing.orderCode, input.action === "card", origin, partnerCheckoutHash);
    const dispatched = ["DISPATCHED", "DELIVERED"].includes(existing.status);
    return { ...payment, sandbox: existing.paymentProvider === sandbox, code: existing.orderCode, review: existing.reviewRequired, total: existing.totalPkr,
      status: payment.paid && existing.status === "PENDING_PAYMENT" ? "PAID" : existing.status,
      ...(dispatched ? { courier: existing.courierName, tracking: existing.trackingCode } : {}) };
  }
  if (!("items" in input)) throw new ApiError("Checkout not found.", 404);
  if (!configured()) throw new ApiError("Sandbox unavailable.", 503);
  const { summary } = await price(prisma, input);
  if (input.action === "quote") return summary;
  if (input.quote !== summary.quote) throw changed();
  const orderCode = generateOrderCode();
  // Only the winning transaction can expose a hosted payment session.
  const payment = await preparePayment("CYBERSOURCE", orderCode, summary.total);
  const d = input.delivery;
  await prisma.$transaction(async tx => {
    const priced = await price(tx, input);
    if (priced.summary.quote !== input.quote) throw changed();
    const ids = [...new Set(input.items.map(i => i.artworkId))];
    const reserved = await tx.yarrowArtwork.updateMany({
      where: { id: { in: ids }, state: "READY", reservedAt: null, expiresAt: { gt: new Date() } },
      data: { reservedAt: new Date() },
    });
    if (reserved.count !== ids.length) throw changed();
    await tx.order.create({ data: {
      orderCode, partnerCheckoutHash, partnerSource: "yarrowweddings", partnerQuoteHash: summary.quote,
      reviewRequired: summary.review, customerName: d.name, customerEmail: d.email, customerPhone: d.phone,
      shippingCity: d.city, shippingLine1: d.address, shippingTier: priced.tier,
      subtotalPkr: summary.subtotal, shippingPkr: summary.shipping, totalPkr: summary.total,
      paymentMethod: "CYBERSOURCE", paymentProvider: sandbox,
      payments: { create: { ...payment, provider: sandbox, amountPkr: summary.total } },
      items: { create: priced.lines },
    } });
  }, { isolationLevel: "Serializable" });
  return { code: orderCode, paid: false, total: summary.total, review: summary.review };
}
