import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { readObjectBuffer } from "@/lib/storage";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  await connection();

  try {
    await requireAdminApi();
    const { id } = await ctx.params;
    const order = await prisma.order.findUnique({
      where: { id },
      select: { paymentScreenshotKey: true },
    });
    if (!order?.paymentScreenshotKey) {
      return new NextResponse("Not found", { status: 404 });
    }
    const buffer = await readObjectBuffer(order.paymentScreenshotKey);
    if (!buffer) return new NextResponse("Not found", { status: 404 });
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
