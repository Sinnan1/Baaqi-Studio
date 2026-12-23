import { connection, NextResponse } from "next/server";
import { realOrders } from "@/lib/safepay";
import { prisma } from "@/lib/db";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function GET() {
  await connection();

  try {
    await requireAdminApi();
    const [
      totalOrders,
      awaitingVerification,
      paidOrders,
      inProduction,
      dispatched,
      mouldingCount,
      mediaCount,
      sampleCount,
    ] = await Promise.all([
      prisma.order.count({ where: realOrders }),
      prisma.order.count({ where: { ...realOrders, status: "AWAITING_VERIFICATION" } }),
      prisma.order.count({ where: { ...realOrders, status: "PAID" } }),
      prisma.order.count({
        where: { ...realOrders, status: { in: ["PRINT_READY", "IN_FRAMING", "PACKED"] } },
      }),
      prisma.order.count({ where: { ...realOrders, status: { in: ["DISPATCHED", "DELIVERED"] } } }),
      prisma.frameMoulding.count(),
      prisma.mediaAsset.count(),
      prisma.sampleArtwork.count(),
    ]);
    return NextResponse.json({
      ok: true,
      counts: {
        totalOrders,
        awaitingVerification,
        paidOrders,
        inProduction,
        dispatched,
        mouldingCount,
        mediaCount,
        sampleCount,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
