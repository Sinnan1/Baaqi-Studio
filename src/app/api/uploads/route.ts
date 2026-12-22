import { PHOTO_MAX_BYTES } from "@/lib/photo-limit";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { putObject } from "@/lib/storage";
import { processArtworkUpload } from "@/lib/image";
import { signUploadToken } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/http";

const MAX_REQUEST_BYTES = PHOTO_MAX_BYTES + 1024 * 1024;

export async function POST(request: Request) {
  try {
    const lengthHeader = request.headers.get("content-length");
    if (lengthHeader && Number(lengthHeader) > MAX_REQUEST_BYTES) {
      throw new ApiError("Photo upload is too large (maximum 30 MB).", 413);
    }

    const form = await request.formData().catch(() => {
      throw new ApiError("Upload the photo as multipart form data.", 400);
    });
    const file = form.get("photo");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw new ApiError("Choose a photograph to upload.", 400);
    }

    const originalName =
      typeof file.name === "string" && file.name.trim()
        ? file.name.trim().slice(0, 180)
        : "photo";
    const buffer = Buffer.from(await file.arrayBuffer());
    const processed = await processArtworkUpload(buffer);

    const key = `uploads/${crypto.randomUUID()}.${processed.ext}`;
    await putObject(key, processed.buffer, processed.mime);

    const upload = await prisma.uploadedArtwork.create({
      data: {
        key,
        mime: processed.mime,
        width: processed.width,
        height: processed.height,
        bytes: processed.buffer.byteLength,
        originalName,
      },
    });

    return NextResponse.json({
      ok: true,
      upload: {
        id: upload.id,
        width: upload.width,
        height: upload.height,
        bytes: upload.bytes,
        originalName: upload.originalName,
        previewUrl: `/api/uploads/${upload.id}/preview?token=${signUploadToken(upload.id)}`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
