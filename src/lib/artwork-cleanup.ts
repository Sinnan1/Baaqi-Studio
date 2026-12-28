import "server-only";
import { prisma } from "./db";
import { deleteObject } from "./storage";

async function remove(key: string) {
  try { await deleteObject(key); }
  catch (error) {
    const e = error as { name?: string; code?: string };
    if (e.name !== "NoSuchKey" && e.name !== "NotFound" && e.code !== "ENOENT") throw error;
  }
}

// A small bounded batch per invocation. Retry failed storage deletions on the next run.
export async function cleanupExpiredArtwork() {
  const where = { expiresAt: { lt: new Date() }, orderItems: { none: {} } };
  const candidates = await prisma.uploadedArtwork.findMany({
    where, select: { id: true }, orderBy: [{ expiresAt: "asc" }, { id: "asc" }], take: 20,
  });
  let deleted = 0, failed = 0;
  for (const { id } of candidates) {
    try {
      const removed = await prisma.$transaction(async tx => {
        const locked = await tx.$queryRaw<{ id: string }[]>
          `SELECT id FROM "UploadedArtwork" WHERE id = ${id} FOR UPDATE SKIP LOCKED`;
        if (!locked.length) return false;
        const row = await tx.uploadedArtwork.findFirst({ where: { id, ...where } });
        if (!row) return false;
        await Promise.all([remove(row.key), row.thumbKey && remove(row.thumbKey)]);
        await tx.uploadedArtwork.delete({ where: { id } });
        return true;
      }, { timeout: 15000 });
      if (removed) deleted++;
    } catch {
      failed++;
      console.error("Artwork cleanup failed", id);
    }
  }
  return { examined: candidates.length, deleted, failed };
}
