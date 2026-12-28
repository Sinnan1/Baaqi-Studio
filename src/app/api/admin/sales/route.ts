import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { realOrders } from "@/lib/safepay";
import { handleApiError, requireAdminApi, ApiError } from "@/lib/http";
import { summarizeSales } from "@/lib/admin-sales";

export async function GET(request: Request) {
  await connection();
  try {
    await requireAdminApi();
    const days = Number(new URL(request.url).searchParams.get("days"));
    if (![7,30,90].includes(days)) throw new ApiError("Invalid sales period.");
    const end = Date.now();
    const orders = await prisma.order.findMany({
      where: { ...realOrders, paymentVerifiedAt: { gte: new Date(end-2*days*86400000), lt: new Date(end) } },
      select: { paymentVerifiedAt:true, totalPkr:true, items:{select:{mouldingName:true,finishTag:true,sizeCode:true,quantity:true}} },
    });
    return Response.json(summarizeSales(orders,days,end),{headers:{"Cache-Control":"private, no-store"}});
  } catch(error) {
    return handleApiError(error);
  }
}
