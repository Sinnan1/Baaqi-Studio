import { NextResponse } from "next/server";
import { deleteSampleArtwork, updateSampleArtwork } from "@/lib/admin-data";
import { handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";
import { revalidateCatalog } from "@/lib/revalidate";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await ctx.params;
    const samples = await updateSampleArtwork(id, await parseJsonBody(request));
    revalidateCatalog();
    return NextResponse.json({ ok: true, samples });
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
    const samples = await deleteSampleArtwork(id);
    revalidateCatalog();
    return NextResponse.json({ ok: true, samples });
  } catch (error) {
    return handleApiError(error);
  }
}
