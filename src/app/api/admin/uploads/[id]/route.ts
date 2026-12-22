import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { readObjectBuffer } from "@/lib/storage";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  await connection();

  try {
    await requireAdminApi();
    const { id } = await ctx.params;
    const upload = await prisma.uploadedArtwork.findUnique({ where: { id } });
    if (!upload) return new NextResponse("Not found", { status: 404 });
    const buffer = await readObjectBuffer(upload.key);
    if (!buffer) return new NextResponse("Not found", { status: 404 });
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": upload.mime || "application/octet-stream",
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="${encodeURIComponent(
          upload.originalName || "artwork"
        )}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
