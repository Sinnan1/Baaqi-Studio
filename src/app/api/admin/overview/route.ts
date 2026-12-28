import { connection, NextResponse } from "next/server";
import { realOrders } from "@/lib/safepay";
import { prisma } from "@/lib/db";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function GET() {
  await connection();

  try {
    await requireAdminApi();
    // Pakistan calendar days, including today and the previous seven-day period.
    const day = 86400000;
    const offset = 5 * 3600000;
    const today = Math.floor((Date.now()+offset)/day)*day-offset;
    const start = today-13*day;
    const [
      totalOrders,
      awaitingVerification,
      paidOrders,
      inProduction,
      dispatched,
      mouldingCount,
      mediaCount,
      sampleCount,
      outOfStock,
      recent,
      verified,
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
      prisma.frameMoulding.count({ where: { isInStock: false } }),
      prisma.order.findMany({
        where: realOrders, orderBy: { createdAt: "desc" }, take: 6,
        select: { id: true, orderCode: true, customerName: true, status: true, totalPkr: true, createdAt: true },
      }),
      prisma.order.findMany({
        where: { ...realOrders, paymentVerifiedAt: { gte: new Date(start) } },
        select: { paymentVerifiedAt: true, totalPkr: true, items: { select: { mouldingName: true, quantity: true } } },
      }),
    ]);
    const totals = Array<number>(14).fill(0);
    const units = new Map<string,number>();
    for (const order of verified) {
      if (!order.paymentVerifiedAt) continue;
      const index = Math.floor((order.paymentVerifiedAt.getTime()-start)/day);
      if (index<0 || index>13) continue;
      totals[index] += order.totalPkr;
      if (index>=7) for (const item of order.items) {
        const name = item.mouldingName || "Unnamed frame";
        units.set(name,(units.get(name) || 0)+item.quantity);
      }
    }
    return NextResponse.json({
      ok: true,
      week: { today, totals, best: [...units].sort((a,b)=>b[1]-a[1]).slice(0,4) },
      recent,
      counts: {
        outOfStock,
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
