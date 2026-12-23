import { timingSafeEqual } from "node:crypto";
import { partnerCheckout } from "@/lib/yarrow-checkout";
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
  try {
    const result = await partnerCheckout(await request.json(), new URL(request.url).origin);
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : error instanceof ZodError ? 422 : 503;
    return Response.json({ error: "Checkout unavailable" }, { status });
  }
}
