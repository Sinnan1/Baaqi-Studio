import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError } from "@/lib/http";
import { normalizeOrderCode } from "@/lib/orders";

export async function POST(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const orderCode = normalizeOrderCode(code);
    if (!orderCode) {
      throw new ApiError("Order code is required.", 400);
    }

    const existing = await prisma.order.findFirst({
      where: { orderCode, partnerCheckoutHash: null },
      select: { id: true, status: true, paymentScreenshotKey: true },
    });

    if (!existing) {
      throw new ApiError("Order not found.", 404);
    }

    if (existing.status !== "PENDING_PAYMENT" || existing.paymentScreenshotKey) {
      throw new ApiError(
        "Only unpaid orders without a submitted payment screenshot can be cancelled directly. Please contact the studio for help.",
        409
      );
    }

    await prisma.order.update({
      where: { id: existing.id },
      data: { status: "CANCELLED", events: { create: { label: "Cancelled by customer" } } },
    });

    return NextResponse.json({
      ok: true,
      orderCode,
      status: "CANCELLED",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
