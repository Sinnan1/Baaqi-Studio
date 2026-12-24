import { timingSafeEqual } from "node:crypto";
import { partnerCheckout, type CheckoutTiming } from "@/lib/yarrow-checkout";
import { ApiError } from "@/lib/http";
import { ZodError } from "zod";

export async function POST(request: Request) {
  const secret = process.env.YARROW_CHECKOUT_TOKEN?.trim();
  if (!secret || process.env.SAFEPAY_ENVIRONMENT !== "sandbox") return new Response(null, { status: 404 });
  const auth = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
    return new Response(null, { status: 401 });
  }
  const ms: Partial<Record<CheckoutTiming, number>> = {};
  let status = 200;
  let cause = "";
  let action = "unknown";
  const started = Date.now();
  try {
    const body = await request.json();
    if (["quote", "pay", "status", "card"].includes(body?.action)) action = body.action;
    const result = await partnerCheckout(body, new URL(request.url).origin, (step, elapsed) => { ms[step] = Math.round(elapsed); });
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    status = error instanceof ApiError ? error.status : error instanceof ZodError ? 422 : 503;
    if (status >= 500) {
      const code = error instanceof Error && "code" in error ? String(error.code) : "";
      cause = /^P\d{4}$/.test(code) ? code : error instanceof ApiError ? "gateway" : "unknown";
    }
    return Response.json({ error: "Checkout unavailable" }, { status });
  } finally {
    if (action === "pay" || status >= 500) {
      console.info("partner_checkout_ms " + JSON.stringify({ action, status, cause, ...ms, total: Date.now() - started }));
    }
  }
}
