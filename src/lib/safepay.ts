import "server-only";
import Safepay from "@sfpy/node-core";
import { z } from "zod";
import { prisma } from "./db";
import { ApiError } from "./http";
import { checkReport, trackerToken, validSignature } from "./safepay-validation";

const host = "https://sandbox.api.getsafepay.com";
export const sandbox = "safepay_sandbox";
export const realOrders = { OR: [{ paymentProvider: null }, { paymentProvider: { not: sandbox } }] };

export function configured() {
  return process.env.SAFEPAY_ENVIRONMENT === "sandbox" &&
    Boolean(process.env.SAFEPAY_PUBLIC_KEY && process.env.SAFEPAY_SECRET_KEY &&
      process.env.SAFEPAY_WEBHOOK_SECRET);
}

function credentials() {
  if (!configured()) throw new ApiError("Safepay sandbox is unavailable.", 503);
  return {
    merchant: process.env.SAFEPAY_PUBLIC_KEY!,
    secret: process.env.SAFEPAY_SECRET_KEY!,
    webhook: process.env.SAFEPAY_WEBHOOK_SECRET!,
  };
}

async function request(path: string, body?: object, bearer?: string): Promise<unknown> {
  const { secret } = credentials();
  try {
    const response = await fetch(host + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: "Bearer " + bearer } : { "X-SFPY-MERCHANT-SECRET": secret }),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
      redirect: "error",
      cache: "no-store",
    });
    if (response.ok) return (await response.json()).data;
  } catch {
    // Do not expose tokens or gateway error bodies.
  }
  throw new ApiError("Safepay sandbox did not respond successfully. Please retry.", 502);
}

async function passport() {
  const token = await request("/client/passport/v1/token", {});
  if (typeof token !== "string" || !token) throw new ApiError("Invalid checkout session.", 502);
  return token;
}

const qrSchema = z.object({ code: z.string().min(1), expires: z.number() });

export async function preparePayment(method: "CYBERSOURCE" | "RAAST", orderCode: string, total: number) {
  const setup = z.object({
    tracker: z.object({ token: trackerToken, environment: z.literal("sandbox"), intent: z.string() }),
    capabilities: z.record(z.string(), z.boolean()),
  }).safeParse(await request("/order/payments/v3/", {
    merchant_api_key: credentials().merchant, intent: method, mode: "payment",
    entry_mode: "raw", currency: "PKR", amount: total * 100, metadata: { order_id: orderCode },
  }));
  if (!setup.success || setup.data.tracker.intent !== method) throw new ApiError("Invalid Safepay tracker.", 502);
  if (!setup.data.capabilities[method]) {
    throw new ApiError((method === "RAAST" ? "Raast" : "Card checkout") +
      " is disabled for this Safepay sandbox account. Choose another method.", 409);
  }
  const providerRef = setup.data.tracker.token;
  if (method === "CYBERSOURCE") return { providerRef, methodLabel: "Card or Apple Pay · Safepay sandbox" };
  const qr = z.object({
    tracker: z.object({ token: z.literal(providerRef) }),
    raast_payment: z.object({
      qr_code: z.object({ code: z.string().min(1) }),
      expires_at: z.object({ seconds: z.coerce.number().positive() }),
    }),
  }).safeParse(await request("/order/payments/v3/" + providerRef, {
    payload: { raast: { kind: "DYNAMIC_QR", expiry_in_minutes: 15 } },
  }, await passport()));
  if (!qr.success) throw new ApiError("Could not generate a Safepay QR.", 502);
  const payment = qr.data.raast_payment;
  return { providerRef, methodLabel: "Raast QR · Safepay sandbox",
    rawPayload: { code: payment.qr_code.code, expires: payment.expires_at.seconds * 1000 } };
}

const findPayment = (where: { providerRef: string } | { order: { orderCode: string } }) =>
  prisma.payment.findFirst({ where: { ...where, provider: sandbox }, include: { order: true } });

type Payment = NonNullable<Awaited<ReturnType<typeof findPayment>>>;

async function reconcile(payment: Payment) {
  const { order, providerRef } = payment;
  if (!providerRef || order.paymentProvider !== sandbox || payment.amountPkr !== order.totalPkr ||
      !order.paymentMethod) throw new ApiError("Invalid sandbox order.", 409);
  if (payment.status === "PAID") return true;
  if (order.status !== "PENDING_PAYMENT" || payment.status !== "PENDING") {
    throw new ApiError("Payment closed.", 409);
  }
  const status = checkReport(await request("/reporter/api/v1/payments/" + providerRef), {
    tracker: providerRef, merchant: credentials().merchant,
    amountPkr: order.totalPkr, method: order.paymentMethod,
  });
  if (status === "mismatch") throw new ApiError("Safepay report does not match this order.", 502);
  if (status === "pending") return false;

  // A webhook and a returning customer can arrive at the same time.
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, status: "PENDING", providerRef, provider: sandbox, amountPkr: order.totalPkr },
      data: { status: "PAID", verifiedAt: now, verifiedBy: sandbox },
    });
    if (!changed.count) return;
    const updated = await tx.order.updateMany({
      where: { id: order.id, paymentProvider: sandbox, status: "PENDING_PAYMENT", totalPkr: payment.amountPkr },
      data: { status: "PAID", paymentVerifiedAt: now, paymentVerifiedBy: sandbox, paymentRef: providerRef,
        ...(order.partnerCheckoutHash ? { confirmationQueuedAt: now } : {}) },
    });
    if (!updated.count) throw new ApiError("Order changed during verification.", 409);
  });
  return true;
}

export async function sandboxSession(orderCode: string, openCard: boolean, origin: string, partnerHash?: string) {
  const payment = await findPayment({ order: { orderCode } });
  if (!payment || (payment.order.partnerCheckoutHash ?? undefined) !== partnerHash) {
    throw new ApiError("Sandbox order not found.", 404);
  }
  if (await reconcile(payment)) return { paid: true };
  if (payment.order.paymentMethod === "RAAST") {
    const qr = qrSchema.parse(payment.rawPayload);
    return Date.now() >= qr.expires ? { expired: true } : { qr };
  }
  if (!openCard) return { paid: false };
  const base = process.env.SAFEPAY_RETURN_ORIGIN || origin;
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base) &&
      !(process.env.SAFEPAY_RETURN_ORIGIN && /^https:\/\/[^/]+$/.test(base))) {
    throw new ApiError("Set SAFEPAY_RETURN_ORIGIN for hosted checkout.", 503);
  }
  const back = base + (partnerHash ? "/yarrow-return" : "/track/" + encodeURIComponent(orderCode));
  const client = new Safepay(credentials().secret, { authType: "secret", host });
  const url = client.checkout.createCheckoutUrl({
    env: "sandbox", tbt: await passport(), tracker: payment.providerRef!,
    source: "hosted", order_id: orderCode, redirect_url: back, cancel_url: back + "?cancelled=1",
  });
  return { url };
}

export async function receiveWebhook(request: Request) {
  const { webhook, merchant } = credentials();
  const bytes = Buffer.from(await request.arrayBuffer());
  if (!validSignature(bytes, request.headers.get("X-SFPY-SIGNATURE"), webhook)) {
    throw new ApiError("Invalid webhook signature.", 401);
  }
  let event;
  try { event = JSON.parse(bytes.toString("utf8")); }
  catch { throw new ApiError("Malformed webhook.", 400); }
  if (event?.type !== "payment.succeeded") return;
  const { data } = z.object({
    merchant_api_key: z.literal(merchant),
    data: z.object({ tracker: trackerToken, currency: z.literal("PKR"), amount: z.number().int() }),
  }).parse(event);
  const payment = await findPayment({ providerRef: data.tracker });
  if (!payment) return; // Other sandbox sessions on this merchant.
  if (data.amount !== payment.amountPkr * 100) throw new ApiError("Unexpected payment amount.", 409);
  if (!await reconcile(payment)) throw new ApiError("Waiting for Safepay capture.", 503);
}
