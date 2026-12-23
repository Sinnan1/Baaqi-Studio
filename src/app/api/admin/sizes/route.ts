import { NextResponse } from "next/server";
import { updateFrameSizes } from "@/lib/admin-data";
import { handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";
import { revalidateCatalog } from "@/lib/revalidate";

export async function PATCH(request: Request) {
  try {
    await requireAdminApi();
    const body = await parseJsonBody(request);
    const data = await updateFrameSizes(body);
    revalidateCatalog();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
