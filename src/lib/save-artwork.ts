import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { UploadedArtwork } from "@prisma/client";
import { prisma } from "@/lib/db";
import { deleteObject, putObject } from "@/lib/storage";
import { processArtworkUpload } from "@/lib/image";
import { signUploadToken } from "@/lib/auth";

function receipt(upload: UploadedArtwork) {
  const { id, width, height, bytes, originalName } = upload;
  return NextResponse.json({
    ok: true,
    upload: {
      id, width, height, bytes, originalName,
      previewUrl: "/api/uploads/" + id + "/preview?token=" + signUploadToken(id),
    },
  });
}

export async function previousReceipt(transferId: string) {
  const row = await prisma.uploadedArtwork.findUnique({ where: { transferId } });
  return row && receipt(row);
}

export async function saveArtwork(buffer: Buffer, originalName: string, transferId?: string) {
  const processed = await processArtworkUpload(buffer);
  // Each attempt owns its keys, even when concurrent finishes race.
  const uuid = crypto.randomUUID();
  const key = "uploads/" + uuid + "." + processed.ext;
  const thumbKey = "uploads/thumbs/" + uuid + ".webp";
  let upload: UploadedArtwork;
  try {
    await putObject(key, processed.buffer, processed.mime);
    await putObject(thumbKey, processed.thumbnail, "image/webp");
    const createdAt = new Date();
    upload = await prisma.uploadedArtwork.create({
      data: {
        createdAt, expiresAt: new Date(createdAt.getTime() + 72 * 3600000),
        key, thumbKey, transferId, originalName, mime: processed.mime,
        width: processed.width, height: processed.height, bytes: processed.buffer.byteLength,
      },
    });
  } catch (error) {
    const cleanup = await Promise.allSettled([deleteObject(key), deleteObject(thumbKey)]);
    if (cleanup.some(r => r.status === "rejected")) console.error("Artwork rollback incomplete", uuid);
    if (transferId && (error as { code?: string })?.code === "P2002") {
      const existing = await previousReceipt(transferId);
      if (existing) return existing;
    }
    throw error;
  }
  return receipt(upload);
}
