import { connection, NextResponse } from "next/server";
import { getPublicOrderByCode } from "@/lib/orders";
import { handleApiError, jsonError } from "@/lib/http";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ code: string }> }
) {
  await connection();

  try {
    const { code } = await ctx.params;
    const order = await getPublicOrderByCode(code);
    if (!order) return jsonError("Order not found.", 404);
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    return handleApiError(error);
  }
}
