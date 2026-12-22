import { NextResponse } from "next/server";
import { saveMouldingPrompts } from "@/lib/admin-data";
import { handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";
import { revalidateCatalog } from "@/lib/revalidate";

export async function PUT(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await ctx.params;
    const data = await saveMouldingPrompts(id, await parseJsonBody(request));
    revalidateCatalog();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
