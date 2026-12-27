import { checkJob, checkTransition, printPlan, needsReview } from "./fulfilment";
import "server-only";
import { preparePayment, sandbox, realOrders } from "./safepay";
import crypto from "node:crypto";
import { validWall, type Composition } from "./sets/line";
import { mountsSchema, purchasedGuide, validMounts } from "./sets/purchased";
import { supportsWallSet } from "./sets/layout";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/http";
import { signUploadToken } from "@/lib/auth";
import {
  checkArtworkAccess, orderItemSchema, printSignature, printSnapshot, readPrintSnapshot,
} from "@/lib/print-snapshot";
import { putObject, deleteObject } from "@/lib/storage";
import { calculatePromoDiscount } from "@/lib/promos";
import { getDefaultPaymentProvider, shippingTierForCity } from "@/lib/payments";
import { manualConfig, manualSchema, readSettings } from "./studio-settings";
import { ORDER_STATUS_LABELS } from "./order-types";
import type {
  AdminOrderDTO,
  AdminOrderItemDTO,
  CreateOrderResponse,
  OrderStatusValue,
  PaymentConfig,
  PublicOrder,
  PublicOrderItem,
} from "@/lib/order-types";

const ORDER_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generateOrderCode(): string {
  const year = new Date().getFullYear();
  const bytes = crypto.randomBytes(8);
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += ORDER_CODE_ALPHABET[bytes[i] % ORDER_CODE_ALPHABET.length];
  }
  return `BQ-${year}-${code}`;
}

export function normalizeOrderCode(code: string): string {
  return code.trim().toUpperCase();
}

const createOrderSchema = z.object({
  expectedShippingPkr: z.number().int().nonnegative().optional(),
  sandboxMethod: z.enum(["RAAST", "CYBERSOURCE"]).optional(),
  promoCode: z.string().trim().max(40).optional().default(""),
  orderNote: z.string().trim().max(400).optional().default(""),
  customer: z.object({
    name: z.string().trim().min(2, "Enter your full name.").max(120),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(160),
    phone: z
      .string()
      .trim()
      .min(7, "Enter a valid phone number.")
      .max(30),
  }),
  shipping: z.object({
    line1: z.string().trim().min(5, "Enter your street address.").max(200),
    line2: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().min(2, "Enter your city.").max(80),
  }),
  items: z
    .array(orderItemSchema)
    .min(1, "Your bag is empty.")
    .max(20, "Too many items in one order."),
});

type OrderWithRelations = Prisma.OrderGetPayload<{
  include: { items: true; payments: true };
}>;

export function previewUrlForUpload(
  uploadId: string | null | undefined
): string | null {
  if (!uploadId) return null;
  return `/api/uploads/${uploadId}/preview?token=${signUploadToken(uploadId)}`;
}

function groupPrints(items: Pick<PublicOrderItem, "printSnapshot">[]) {
  // Prisma does not guarantee relation order. Keep standalone lines stable.
  items.sort((a, b) => {
    const x = a.printSnapshot?.composition.wall, y = b.printSnapshot?.composition.wall;
    if (!x || !y) return Number(!!y) - Number(!!x);
    return x.id.localeCompare(y.id) || x.slot - y.slot;
  });
}

function serializePublicOrder(
  order: OrderWithRelations,
  config: PaymentConfig | null
): PublicOrder {
  const latestPayment = order.payments[0] ?? null;
  const status = order.status as OrderStatusValue;
  const showConfig = status === "PENDING_PAYMENT" || status === "AWAITING_VERIFICATION";
  const items: PublicOrderItem[] = order.items.map((it) => ({
    id: it.id,
    mouldingName: it.mouldingName ?? "Frame moulding",
    finishTag: it.finishTag,
    sizeCode: it.sizeCode ?? "",
    sizeLabel: it.sizeLabel ?? it.sizeCode ?? "",
    dimensionsMm: it.dimensionsMm ?? "",
    mode: it.mode === "FRAMED_PRINT" ? "framed" : "empty",
    orientation: it.orientation,
    quantity: it.quantity,
    unitPricePkr: it.unitPricePkr,
    lineTotalPkr: it.unitPricePkr * it.quantity,
    hasUpload: Boolean(it.uploadedArtworkId || it.sourcePhotoKey),
    artworkPreviewUrl: previewUrlForUpload(it.uploadedArtworkId),
    printSnapshot: readPrintSnapshot(it.cropJson),
  }));
  groupPrints(items);

  return {
    orderCode: order.orderCode,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    customerName: order.customerName,
    shippingCity: order.shippingCity,
    shippingTier: order.shippingTier,
    subtotalPkr: order.subtotalPkr,
    shippingPkr: order.shippingPkr,
    totalPkr: order.totalPkr,
    payment: latestPayment
      ? {
          provider: latestPayment.provider,
          methodLabel: latestPayment.methodLabel,
          status: latestPayment.status,
          verifiedAt: latestPayment.verifiedAt?.toISOString() ?? null,
        }
      : null,
    paymentConfig: showConfig && order.paymentProvider !== sandbox ? config : null,
    screenshotSubmitted: Boolean(order.paymentScreenshotKey),
    courierName: order.courierName,
    trackingCode: order.trackingCode,
    items,
  };
}

async function prepareOrderItems(items: z.infer<typeof orderItemSchema>[]) {
  items.forEach(checkArtworkAccess);
  const mouldingIds = Array.from(new Set(items.map((i) => i.mouldingId)));
  const uploadIds = Array.from(
    new Set(
      items
        .map((i) => i.uploadId)
        .filter((id): id is string => Boolean(id))
    )
  );

  const [mouldings, sizes, uploads] = await Promise.all([
    prisma.frameMoulding.findMany({
      where: { id: { in: mouldingIds } },
      include: { sizeRules: true },
    }),
    prisma.frameSize.findMany({ where: { isActive: true } }),
    uploadIds.length
      ? prisma.uploadedArtwork.findMany({ where: { id: { in: uploadIds } } })
      : Promise.resolve([]),
  ]);

  const mouldingById = new Map(mouldings.map((m) => [m.id, m]));
  const sizeByCode = new Map(sizes.map((s) => [s.code, s]));
  const uploadById = new Map(uploads.map((u) => [u.id, u]));

  const lineItems: Prisma.OrderItemCreateWithoutOrderInput[] = [];

  for (const item of items) {
    const moulding = mouldingById.get(item.mouldingId);
    if (!moulding || !moulding.isActive || !moulding.railKey) {
      throw new ApiError(
        "One of the selected mouldings is no longer available. Please return to the Studio and refresh your bag.",
        409
      );
    }
    if (item.composition?.wall && !supportsWallSet(moulding)) {
      throw new ApiError(`${moulding.name} is too wide for Wall Sets. Please recreate the set with a narrower finish.`, 409);
    }
    const size = sizeByCode.get(item.sizeCode);
    if (!size) {
      throw new ApiError(
        `Size ${item.sizeCode} is no longer offered. Please refresh your bag.`,
        409
      );
    }
    const rule = moulding.sizeRules.find((r) => r.sizeId === size.id);
    if ((rule && !rule.isAvailable) || (item.composition?.wall && moulding.sizeRules.length && !rule)) {
      throw new ApiError(
        `${moulding.name} is not offered in ${size.label}. Please update your bag.`,
        409
      );
    }
    if (!moulding.isInStock || (rule && !rule.isInStock)) {
      throw new ApiError(
        `${moulding.name} (${size.label}) is currently out of stock.`,
        409
      );
    }

    const unitPricePkr =
      item.mode === "framed"
        ? rule?.framedPricePkr ?? size.framedPricePkr
        : rule?.emptyPricePkr ?? size.emptyPricePkr;

    const wall = item.composition?.wall;
    if (wall && (item.quantity !== 1 || item.mode !== "framed" ||
      wall.face !== moulding.faceWidthMm || wall.price !== unitPricePkr)) {
      throw new ApiError("This wall set changed. Review the current sizes and prices in Wall Sets.", 409);
    }
    const upload = item.uploadId ? uploadById.get(item.uploadId) : undefined;
    if (item.mode === "framed" && !upload) {
      throw new ApiError(
        "One of your uploaded photos could not be found. Please upload it again in the Studio.",
        409
      );
    }

    const landscape = item.orientation === "landscape";
    const widthMm = landscape ? size.innerHeightMm : size.innerWidthMm;
    const heightMm = landscape ? size.innerWidthMm : size.innerHeightMm;

    lineItems.push({
      moulding: { connect: { id: moulding.id } },
      size: { connect: { id: size.id } },
      mode: item.mode === "framed" ? "FRAMED_PRINT" : "EMPTY_FRAME",
      orientation: item.orientation,
      quantity: item.quantity,
      unitPricePkr,
      mouldingName: moulding.name,
      finishTag: moulding.finishTag,
      sizeCode: size.code,
      sizeLabel: size.label,
      dimensionsMm: `${widthMm} × ${heightMm} mm`,
      printSource: item.mode === "framed" ? "DIRECT_UPLOAD" : null,
      sourcePhotoKey: upload?.key ?? null,
      cropJson: upload ? printSnapshot(item, upload, { widthMm, heightMm }) : undefined,
      uploadedArtwork: upload ? { connect: { id: upload.id } } : undefined,
    });
  }
  return lineItems;
}

export async function approvePrint(raw: unknown) {
  const { item } = z.strictObject({
    confirmed: z.literal(true),
    item: orderItemSchema.omit({ approval: true }),
  }).parse(raw);
  if (item.mode !== "framed" || !item.composition) {
    throw new ApiError("Review a framed photograph before approval.", 400);
  }
  await prepareOrderItems([item]);
  const approvedAt = new Date().toISOString();
  return { approvedAt, signature: printSignature(item, approvedAt) };
}

export async function createOrderFromBag(
  raw: unknown
): Promise<CreateOrderResponse> {
  const input = createOrderSchema.parse(raw);
  const groups = new Map<string, Composition[]>();
  for (const item of input.items) {
    const c = item.composition;
    if (!c?.wall) continue;
    if (!item.approval) throw new ApiError("Review every wall set print before checkout.", 422);
    const group = groups.get(c.wall.id) ?? [];
    group.push(c);
    groups.set(c.wall.id, group);
  }
  for (const group of groups.values()) {
    if (!validWall(group)) throw new ApiError("Incomplete or overlapping wall set. Please rebuild it in Wall Sets.", 422);
  }
  const lineItems = await prepareOrderItems(input.items);

  const subtotalPkr = lineItems.reduce(
    (sum, it) => sum + (it.unitPricePkr as number) * (it.quantity as number),
    0
  );
  const promo = input.promoCode
    ? calculatePromoDiscount(input.promoCode, subtotalPkr)
    : { rule: null, discountPkr: 0, error: null };
  if (input.promoCode && promo.error) {
    throw new ApiError(promo.error, 400);
  }
  const shippingTier = shippingTierForCity(input.shipping.city);
  const {values} = await readSettings();
  const shippingPkr = values.shipping[shippingTier];
  if (input.expectedShippingPkr !== undefined && input.expectedShippingPkr !== shippingPkr) {
    throw new ApiError("Shipping rates changed. Refresh checkout to review the new total.",409);
  }
  const totalPkr = Math.max(0, subtotalPkr - promo.discountPkr + shippingPkr);

  const provider = getDefaultPaymentProvider();

  let created: OrderWithRelations | null = null;
  for (let attempt = 0; attempt < 6 && !created; attempt += 1) {
    const orderCode = generateOrderCode();
    const test = input.sandboxMethod
      ? await preparePayment(input.sandboxMethod, orderCode, totalPkr,
          input.sandboxMethod === "CYBERSOURCE" ? input.customer : undefined)
      : null;
    try {
      created = await prisma.$transaction(async (tx) => {
        const ids = [...new Set(input.items.flatMap(item => item.uploadId ? [item.uploadId] : []))];
        if (ids.length) {
          // Claim before connecting. An expired row may already be undergoing storage cleanup.
          const claimed = await tx.uploadedArtwork.updateMany({
            where: { id: { in: ids }, OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }] },
            data: { expiresAt: null },
          });
          if (claimed.count !== ids.length)
            throw new ApiError("A photograph expired. Upload it again before ordering.", 409);
        }
        const order = await tx.order.create({
          data: {
            orderCode,
            status: "PENDING_PAYMENT",
            customerName: input.customer.name,
            customerEmail: input.customer.email,
            customerPhone: input.customer.phone,
            shippingLine1: input.shipping.line1,
            shippingLine2: input.shipping.line2 || null,
            shippingCity: input.shipping.city,
            shippingTier,
            subtotalPkr,
            shippingPkr,
            totalPkr,
            manualInstructions: test ? undefined : values.payment,
            paymentMethod: input.sandboxMethod ?? provider.id,
            paymentProvider: test ? sandbox : provider.id,
            items: { create: lineItems },
            payments: {
              create: {
                provider: test ? sandbox : provider.id,
                ...(test ?? { methodLabel: provider.label }),
                amountPkr: totalPkr,
                status: "PENDING",
              },
            },
          },
          include: {
            items: true,
            payments: { orderBy: { createdAt: "desc" } },
          },
        });
        return order;
      });
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code !== "P2002") throw error;
    }
  }
  if (!created) {
    throw new ApiError("Could not reserve an order code. Please retry.", 500);
  }

  return {
    order: serializePublicOrder(created, null),
    instructions: input.sandboxMethod ? null : manualConfig(values.payment),
  };
}

export async function getPublicOrderByCode(
  rawCode: string
): Promise<PublicOrder | null> {
  const code = normalizeOrderCode(rawCode);
  if (!code) return null;
  const order = await prisma.order.findUnique({
    where: { orderCode: code },
    include: {
      items: true,
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order || order.partnerCheckoutHash) return null;
  const manual = order.paymentProvider!==sandbox && ["PENDING_PAYMENT","AWAITING_VERIFICATION"].includes(order.status);
  const payment = manual ? manualSchema.parse(order.manualInstructions ?? (await readSettings()).values.payment) : null;
  return serializePublicOrder(order, payment ? manualConfig(payment) : null);
}

export async function attachPaymentProof(
  rawCode: string,
  processed: { buffer: Buffer; mime: string; ext: string },
  meta: { originalName?: string; paymentRef?: string }
): Promise<PublicOrder> {
  const code = normalizeOrderCode(rawCode);
  const order = await prisma.order.findUnique({
    where: { orderCode: code },
    include: { payments: { orderBy: { createdAt: "desc" } } },
  });
  if (!order) throw new ApiError("Order not found.", 404);
  if (order.paymentProvider === sandbox) throw new ApiError("Sandbox orders are test only.", 409);

  const blocking: OrderStatusValue[] = [
    "PAID",
    "PRINT_READY",
    "IN_FRAMING",
    "PACKED",
    "DISPATCHED",
    "DELIVERED",
    "CANCELLED",
  ];
  if (blocking.includes(order.status as OrderStatusValue)) {
    throw new ApiError(
      "This order can no longer accept a new payment screenshot.",
      409
    );
  }

  const key = `payments/${order.orderCode}/${crypto.randomUUID()}.${processed.ext}`;
  await putObject(key, processed.buffer, processed.mime);

  const previousScreenshot = order.paymentScreenshotKey;
  const paymentRef = meta.paymentRef?.trim().slice(0, 120) || null;

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: {
        events: { create: { label: "Payment proof submitted" } },
        paymentScreenshotKey: key,
        paymentRef: paymentRef ?? order.paymentRef,
        status: "AWAITING_VERIFICATION",
      },
    });
    const latest = order.payments[0];
    const reusable =
      latest &&
      (latest.status === "PENDING" || latest.status === "AWAITING_VERIFICATION");
    if (reusable && latest) {
      await tx.payment.update({
        where: { id: latest.id },
        data: {
          screenshotKey: key,
          providerRef: paymentRef ?? latest.providerRef,
          amountPkr: order.totalPkr,
          status: "AWAITING_VERIFICATION",
        },
      });
    } else {
      await tx.payment.create({
        data: {
          orderId: order.id,
          provider: order.paymentProvider || getDefaultPaymentProvider().id,
          providerRef: paymentRef,
          methodLabel:
            order.paymentProvider === getDefaultPaymentProvider().id
              ? getDefaultPaymentProvider().label
              : order.paymentProvider || "Raast / Bank Transfer",
          amountPkr: order.totalPkr,
          status: "AWAITING_VERIFICATION",
          screenshotKey: key,
        },
      });
    }
  });

  if (previousScreenshot && previousScreenshot !== key) {
    deleteObject(previousScreenshot).catch(() => undefined);
  }

  const updated = await getPublicOrderByCode(code);
  if (!updated) throw new ApiError("Order not found.", 404);
  return updated;
}

function serializeAdminOrder(
  order: Prisma.OrderGetPayload<{
    include: {
      items: true;
      events: true;
      payments: { orderBy: { createdAt: "desc" } };
    };
  }>
): AdminOrderDTO {
  const latest = order.payments[0] ?? null;
  const history: AdminOrderDTO["history"] = [
    { at: order.createdAt.toISOString(), label: "Order placed" },
    ...order.events.map(e=>({at:e.createdAt.toISOString(),label:e.label,actor:e.actor})),
  ];
  if (order.paymentVerifiedAt) history.push({
    at: order.paymentVerifiedAt.toISOString(), label: "Payment verified", actor: order.paymentVerifiedBy,
  });
  for (const item of order.items) {
    const title = [item.mouldingName,item.sizeCode,item.finishTag].filter(Boolean).join(" · ");
    for (const [date,label,actor] of [
      [item.reviewedAt,"Print approved",item.reviewedBy],
      [item.framesRequestedAt,"Frames requested",null],
      [item.framesReceivedAt,"Frames received",null],
      [item.printedAt,"Printing confirmed",null],
    ] as const) {
      if (date) history.push({at:date.toISOString(),label:label+" · "+title,actor});
    }
  }
  history.sort((a,b)=>a.at.localeCompare(b.at));
  const items: AdminOrderItemDTO[] = order.items.map((it) => {
    const plan = printPlan(it);
    return {
    quality: plan ? { ppi: Math.floor(plan.ppi), fit: plan.fit } : null,
    needsReview: needsReview(it),
    reviewedBy: it.reviewedBy,
    framesRequested: !!it.framesRequestedAt,
    framesReceived: !!it.framesReceivedAt,
    printed: !!it.printedAt,
    fileReady: !!it.printFileKey,
    id: it.id,
    mouldingName: it.mouldingName ?? "Frame moulding",
    finishTag: it.finishTag,
    sizeCode: it.sizeCode ?? "",
    sizeLabel: it.sizeLabel ?? it.sizeCode ?? "",
    dimensionsMm: it.dimensionsMm ?? "",
    mode: it.mode === "FRAMED_PRINT" ? "framed" : "empty",
    orientation: it.orientation,
    quantity: it.quantity,
    unitPricePkr: it.unitPricePkr,
    lineTotalPkr: it.unitPricePkr * it.quantity,
    uploadedArtworkId: it.uploadedArtworkId,
    printSnapshot: readPrintSnapshot(it.cropJson),
    artworkUrl: it.uploadedArtworkId
      ? `/api/admin/uploads/${it.uploadedArtworkId}`
      : null,
    };
  });
  groupPrints(items);
  return {
    history,
    reviewRequired: order.reviewRequired || items.some(i => i.needsReview),
    partnerSource: order.partnerSource,
    id: order.id,
    orderCode: order.orderCode,
    status: order.status as OrderStatusValue,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    shippingLine1: order.shippingLine1,
    shippingLine2: order.shippingLine2,
    shippingCity: order.shippingCity,
    shippingTier: order.shippingTier,
    subtotalPkr: order.subtotalPkr,
    shippingPkr: order.shippingPkr,
    totalPkr: order.totalPkr,
    paymentMethod: order.paymentMethod,
    paymentProvider: order.paymentProvider,
    paymentVerifiedAt: order.paymentVerifiedAt?.toISOString() ?? null,
    paymentVerifiedBy: order.paymentVerifiedBy,
    courierName: order.courierName,
    trackingCode: order.trackingCode,
    screenshotKey: order.paymentScreenshotKey,
    proofUrl: order.paymentScreenshotKey
      ? `/api/admin/orders/${order.id}/proof?v=${order.updatedAt.getTime()}`
      : null,
    payment: latest
      ? {
          id: latest.id,
          provider: latest.provider,
          methodLabel: latest.methodLabel,
          amountPkr: latest.amountPkr,
          status: latest.status,
          screenshotKey: latest.screenshotKey,
          verifiedAt: latest.verifiedAt?.toISOString() ?? null,
          verifiedBy: latest.verifiedBy,
          createdAt: latest.createdAt.toISOString(),
        }
      : null,
    items,
  };
}

export async function listAdminOrders(): Promise<AdminOrderDTO[]> {
  const orders = await prisma.order.findMany({
    where: realOrders,
    orderBy: { createdAt: "desc" },
    include: {
      items: true,
      events: true,
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  return orders.map(serializeAdminOrder);
}

const updateOrderSchema = z.object({
  itemId: z.string().optional(),
  hardware: z.strictObject({ setId: z.uuid(), confirmed: z.literal(true), mounts: mountsSchema.nullable(), revision: z.string().nullable() }).optional(),
  action: z
    .enum(["verify_mounts", "verify_payment", "reject_payment", "set_status", "set_shipping", "approve_print", "request_frames", "receive_frames", "mark_printed"])
    .optional(),
  status: z
    .enum([
      "PENDING_PAYMENT",
      "AWAITING_VERIFICATION",
      "PAID",
      "PRINT_READY",
      "IN_FRAMING",
      "PACKED",
      "DISPATCHED",
      "DELIVERED",
      "CANCELLED",
    ])
    .optional(),
  courierName: z.string().trim().max(80).optional(),
  trackingCode: z.string().trim().max(120).optional(),
});

const PRODUCTION_STATUSES: OrderStatusValue[] = [
  "PRINT_READY",
  "IN_FRAMING",
  "PACKED",
  "DISPATCHED",
  "DELIVERED",
];

export async function updateAdminOrder(
  orderId: string,
  raw: unknown,
  adminEmail: string
): Promise<AdminOrderDTO> {
  const input = updateOrderSchema.parse(raw);
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true, payments: { orderBy: { createdAt: "desc" } } },
  });
  if (!order) throw new ApiError("Order not found.", 404);
  if (order.paymentProvider === sandbox) throw new ApiError("Sandbox orders are test only.", 409);
  const latestPayment = order.payments[0] ?? null;
  const now = new Date();

  const data: Prisma.OrderUpdateInput = {};
  const paymentUpdates: Prisma.PaymentUpdateInput[] = [];

  const action =
    input.action ??
    (input.status
      ? input.status === "PAID" && order.status === "AWAITING_VERIFICATION"
        ? "verify_payment"
        : "set_status"
      : input.courierName !== undefined || input.trackingCode !== undefined
      ? "set_shipping"
      : undefined);

  if (action === "verify_mounts") {
    checkJob(order);
    const inputSet = input.hardware;
    if (!inputSet || order.partnerSource) throw new ApiError("Select a storefront Wall Set.", 422);
    const guide = purchasedGuide(order.items.map(i => ({
      id: i.id, sizeLabel: i.sizeLabel ?? "", quantity: i.quantity, printSnapshot: readPrintSnapshot(i.cropJson),
    })), inputSet.setId);
    if (!guide || guide.items.some(line => !order.items.find(i => i.id === line.id)?.framesReceivedAt))
      throw new ApiError("Confirm receipt of every frame in this set first.", 409);
    const first = guide.items[0];
    const snapshot = first.printSnapshot!;
    if ((snapshot.hardware?.verifiedAt ?? null) !== inputSet.revision)
      throw new ApiError("Measurements changed. Refresh this order.", 409);
    if (inputSet.mounts && !validMounts(guide.plan, inputSet.mounts))
      throw new ApiError("Check every slot and measure both points from the left edge in millimetres.", 422);
    if (inputSet.mounts) snapshot.hardware = { verifiedAt: now.toISOString(), mounts: inputSet.mounts };
    else delete snapshot.hardware;
    data.items = { update: { where: { id: first.id }, data: { cropJson: snapshot } } };
  }
  if (action && ["approve_print", "request_frames", "receive_frames", "mark_printed"].includes(action)) {
    const approval = action === "approve_print";
    checkJob(order, approval);
    const item = order.items.find(i => i.id === input.itemId);
    if (!item || !["PAID", "PRINT_READY"].includes(order.status)) throw new ApiError("Inactive order item.", 409);
    const patch = approval && needsReview(item) && printPlan(item)
      ? { reviewedAt: now, reviewedBy: adminEmail }
      : action === "request_frames" && !item.framesRequestedAt ? { framesRequestedAt: now }
      : action === "receive_frames" && item.framesRequestedAt && !item.framesReceivedAt ? { framesReceivedAt: now }
      : action === "mark_printed" && item.printFileKey && !item.printedAt ? { printedAt: now }
      : null;
    if (!patch) throw new ApiError("Check the previous production step first.", 409);
    data.items = { update: { where: { id: item.id }, data: patch } };
    if (approval) data.reviewRequired = order.items.some(i => i.id !== item.id && needsReview(i));
  }
  if (order.partnerSource && (action === "verify_payment" || action === "reject_payment")) {
    throw new ApiError("Partner payments require provider verification.", 409);
  }
  if (action === "verify_payment") {
    if (order.status !== "AWAITING_VERIFICATION" && order.status !== "PENDING_PAYMENT") {
      throw new ApiError(
        "Only orders awaiting payment verification can be marked paid.",
        409
      );
    }
    data.status = "PAID";
    data.paymentVerifiedAt = now;
    data.paymentVerifiedBy = adminEmail;
    if (latestPayment) {
      paymentUpdates.push({
        status: "PAID",
        verifiedAt: now,
        verifiedBy: adminEmail,
      });
    } else {
      const provider = getDefaultPaymentProvider();
      await prisma.payment.create({
        data: {
          orderId: order.id,
          provider: provider.id,
          methodLabel: provider.label,
          amountPkr: order.totalPkr,
          status: "PAID",
          screenshotKey: order.paymentScreenshotKey,
          verifiedAt: now,
          verifiedBy: adminEmail,
        },
      });
    }
  } else if (action === "reject_payment") {
    if (order.status !== "AWAITING_VERIFICATION") {
      throw new ApiError("Only orders awaiting verification can be sent back.", 409);
    }
    data.status = "PENDING_PAYMENT";
    data.paymentScreenshotKey = null;
    if (latestPayment) {
      paymentUpdates.push({
        status: "FAILED",
        verifiedAt: null,
        verifiedBy: null,
      });
    }
  } else if (action === "set_status") {
    const next = input.status;
    if (!next) throw new ApiError("Choose a status.", 400);
    if (next === "CANCELLED") {
      if (PRODUCTION_STATUSES.includes(order.status as OrderStatusValue)) throw new ApiError("Already in production.", 409);
    } else {
      checkTransition(order, next, input.courierName ?? order.courierName ?? "", input.trackingCode ?? order.trackingCode ?? "");
    }
    data.status = next;
    if (next === "CANCELLED" && latestPayment && latestPayment.status !== "PAID") {
      paymentUpdates.push({ status: "CANCELLED" });
    }
  }

  if (input.courierName !== undefined || input.trackingCode !== undefined) {
    checkJob(order);
    if (!input.courierName || !input.trackingCode) throw new ApiError("Enter courier and tracking together.", 409);
  }
  if (input.courierName !== undefined) {
    data.courierName = input.courierName.trim() || null;
  }
  if (input.trackingCode !== undefined) {
    data.trackingCode = input.trackingCode.trim() || null;
  }

  if (Object.keys(data).length === 0 && paymentUpdates.length === 0) {
    throw new ApiError("Nothing to update.", 400);
  }

  const labels:string[] = [];
  if (action === "verify_mounts" && input.hardware) labels.push((input.hardware.mounts ? "Mounts verified · " : "Mounts withdrawn · ") + input.hardware.setId);
  if (action==="reject_payment") labels.push("Payment proof rejected");
  if (action==="set_status" && input.status) labels.push(ORDER_STATUS_LABELS[input.status]);
  if (input.courierName && input.trackingCode &&
      (input.courierName!==order.courierName || input.trackingCode!==order.trackingCode)) {
    labels.push("Shipping saved · "+input.courierName+" · "+input.trackingCode);
  }
  if (labels.length) data.events = {create:labels.map(label=>({label,actor:adminEmail,createdAt:now}))};

  const updated = await prisma.$transaction(async (tx) => {
    if (latestPayment && paymentUpdates.length > 0) {
      await tx.payment.update({
        where: { id: latestPayment.id },
        data: paymentUpdates[0],
      });
    }
    return tx.order.update({
      where: { id: order.id, updatedAt: order.updatedAt },
      data: { ...data, updatedAt: now },
      include: {
        items: true,
        events: true,
        payments: { orderBy: { createdAt: "desc" } },
      },
    });
  });

  return serializeAdminOrder(updated);
}
