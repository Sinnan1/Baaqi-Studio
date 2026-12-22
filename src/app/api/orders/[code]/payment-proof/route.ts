import { NextResponse } from "next/server";
import { attachPaymentProof } from "@/lib/orders";
import { processPaymentProof } from "@/lib/image";
import { ApiError, handleApiError } from "@/lib/http";

const MAX_REQUEST_BYTES = 15 * 1024 * 1024;

export async function POST(
  request: Request,
  ctx: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await ctx.params;
    const lengthHeader = request.headers.get("content-length");
    if (lengthHeader && Number(lengthHeader) > MAX_REQUEST_BYTES) {
      throw new ApiError("Payment screenshot is too large (maximum 10 MB).", 413);
    }
    const form = await request.formData().catch(() => {
      throw new ApiError("Upload the screenshot as multipart form data.", 400);
    });
    const file = form.get("screenshot");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw new ApiError("Attach your payment screenshot.", 400);
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const processed = await processPaymentProof(buffer);
    const paymentRefValue = form.get("paymentRef");
    const paymentRef =
      typeof paymentRefValue === "string" ? paymentRefValue : undefined;
    const originalName =
      typeof file.name === "string" && file.name.trim()
        ? file.name.trim().slice(0, 180)
        : "payment-screenshot.jpg";

    const order = await attachPaymentProof(
      code,
      { buffer: processed.buffer, mime: processed.mime, ext: processed.ext },
      { originalName, paymentRef }
    );

    return NextResponse.json({ ok: true, order });
  } catch (error) {
    return handleApiError(error);
  }
}
