import { NextResponse } from "next/server";
import { deleteMoulding, updateMoulding } from "@/lib/admin-data";
import { handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";
import { revalidateCatalog } from "@/lib/revalidate";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await ctx.params;
    const data = await updateMoulding(id, await parseJsonBody(request));
    revalidateCatalog();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await ctx.params;
    const data = await deleteMoulding(id);
    revalidateCatalog();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
