import { NextResponse } from "next/server";
import { updateAdminOrder } from "@/lib/orders";
import { handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAdminApi();
    const { id } = await ctx.params;
    const order = await updateAdminOrder(
      id,
      await parseJsonBody(request),
      session.email
    );
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    return handleApiError(error);
  }
}
