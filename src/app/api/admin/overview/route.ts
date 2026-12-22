import { connection, NextResponse } from "next/server";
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
      prisma.order.count(),
      prisma.order.count({ where: { status: "AWAITING_VERIFICATION" } }),
      prisma.order.count({ where: { status: "PAID" } }),
      prisma.order.count({
        where: { status: { in: ["PRINT_READY", "IN_FRAMING", "PACKED"] } },
      }),
      prisma.order.count({ where: { status: { in: ["DISPATCHED", "DELIVERED"] } } }),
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
