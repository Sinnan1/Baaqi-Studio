import { NextResponse } from "next/server";
import { deleteUnusedMediaAsset } from "@/lib/admin-data";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await ctx.params;
    const media = await deleteUnusedMediaAsset(id);
    return NextResponse.json({ ok: true, media });
  } catch (error) {
    return handleApiError(error);
  }
}
