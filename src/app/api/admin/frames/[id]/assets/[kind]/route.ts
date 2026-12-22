import { NextResponse } from "next/server";
import {
  removeMouldingAsset,
  saveMouldingAsset,
  type FrameAssetKindInput,
} from "@/lib/admin-data";
import { processFrameAsset } from "@/lib/image";
import {
  ApiError,
  handleApiError,
  requireAdminApi,
} from "@/lib/http";
import { revalidateCatalog } from "@/lib/revalidate";

const KINDS: FrameAssetKindInput[] = ["rail", "depth", "corner"];
const MAX_BYTES = 20 * 1024 * 1024;

function parseKind(value: string): FrameAssetKindInput {
  if (!KINDS.includes(value as FrameAssetKindInput)) {
    throw new ApiError("Unknown asset kind. Use rail, depth or corner.", 400);
  }
  return value as FrameAssetKindInput;
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string; kind: string }> }
) {
  try {
    await requireAdminApi();
    const { id, kind: rawKind } = await ctx.params;
    const kind = parseKind(rawKind);

    const lengthHeader = request.headers.get("content-length");
    if (lengthHeader && Number(lengthHeader) > MAX_BYTES) {
      throw new ApiError("Frame image is too large (maximum 20 MB).", 413);
    }
    const form = await request.formData().catch(() => {
      throw new ApiError("Upload the image as multipart form data.", 400);
    });
    const file = form.get("file");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw new ApiError("Choose an image file to upload.", 400);
    }
    const originalName =
      typeof file.name === "string" && file.name.trim()
        ? file.name.trim().slice(0, 180)
        : `${kind}.png`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const processed = await processFrameAsset(kind, buffer);
    const data = await saveMouldingAsset(id, kind, processed, originalName);
    revalidateCatalog();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string; kind: string }> }
) {
  try {
    await requireAdminApi();
    const { id, kind: rawKind } = await ctx.params;
    const kind = parseKind(rawKind);
    const data = await removeMouldingAsset(id, kind);
    revalidateCatalog();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
