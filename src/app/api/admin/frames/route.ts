import { connection, NextResponse } from "next/server";
import { createMoulding, getAdminFramesData } from "@/lib/admin-data";
import { handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";
import { revalidateCatalog } from "@/lib/revalidate";

export async function GET() {
  await connection();

  try {
    await requireAdminApi();
    return NextResponse.json({ ok: true, data: await getAdminFramesData() });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdminApi();
    const body = await parseJsonBody(request);
    const data = await createMoulding(body);
    revalidateCatalog();
    return NextResponse.json({ ok: true, data }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
