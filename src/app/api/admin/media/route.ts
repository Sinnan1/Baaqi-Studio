import { connection, NextResponse } from "next/server";
import { listAdminMedia } from "@/lib/admin-data";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function GET() {
  await connection();

  try {
    await requireAdminApi();
    return NextResponse.json({ ok: true, media: await listAdminMedia() });
  } catch (error) {
    return handleApiError(error);
  }
}
