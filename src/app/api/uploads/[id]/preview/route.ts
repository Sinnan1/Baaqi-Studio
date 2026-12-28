import { connection, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { readObjectBuffer } from "@/lib/storage";
import { isAdminAuthenticated, verifyUploadToken } from "@/lib/auth";

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await ctx.params;
  const token = request.nextUrl.searchParams.get("token");
  const authorized =
    verifyUploadToken(id, token) || (await isAdminAuthenticated());
  if (!authorized) {
    return new Response("Forbidden", { status: 403 });
  }

  const upload = await prisma.uploadedArtwork.findUnique({ where: { id } });
  if (!upload) return new Response("Not found", { status: 404 });

  const thumb = request.nextUrl.searchParams.get("variant") === "thumb" && upload.thumbKey;
  const buffer = await readObjectBuffer(thumb || upload.key);
  if (!buffer) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": thumb ? "image/webp" : upload.mime || "application/octet-stream",
      "Content-Length": String(buffer.byteLength),
      "Cache-Control": "private, max-age=3600",
      "Content-Disposition": `inline; filename="${encodeURIComponent(
        thumb ? "preview.webp" : upload.originalName || "photo"
      )}"`,
    },
  });
}
