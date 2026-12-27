import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { putObject } from "@/lib/storage";
import { processArtworkUpload } from "@/lib/image";
import { signUploadToken } from "@/lib/auth";

export async function saveArtwork(buffer: Buffer, originalName: string) {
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
}
