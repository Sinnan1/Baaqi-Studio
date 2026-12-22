import { connection, NextResponse } from "next/server";
import { listAdminOrders } from "@/lib/orders";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function GET() {
  await connection();

  try {
    await requireAdminApi();
    return NextResponse.json({ ok: true, orders: await listAdminOrders() });
  } catch (error) {
    return handleApiError(error);
  }
}
