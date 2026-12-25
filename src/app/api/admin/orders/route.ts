import { readSettings } from "@/lib/studio-settings";
import { connection, NextResponse } from "next/server";
import { listAdminOrders } from "@/lib/orders";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function GET() {
  await connection();

  try {
    await requireAdminApi();
    const [orders,{values:{business,invoice}}] = await Promise.all([listAdminOrders(),readSettings()]);
    return NextResponse.json({ ok: true, orders, branding:{business,invoice} });
  } catch (error) {
    return handleApiError(error);
  }
}
