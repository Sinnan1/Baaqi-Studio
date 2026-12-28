import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { PHOTO_MAX_BYTES } from "@/lib/photo-limit";
import { deleteObject, getStorageDriver, putObject } from "@/lib/storage";

const day = 86400000;
const expiry = () => new Date(Date.now() + day);
const fields = { id: true, width: true, height: true, expiresAt: true } as const;

function localPilot() {
  return process.env.NODE_ENV === "development" && process.env.YARROW_LOCAL_PILOT === "1" &&
    process.env.SAFEPAY_ENVIRONMENT === "sandbox" && process.env.YARROW_B2_BUCKET === "yarrow-pilot";
}

function requirePrivateStorage() {
  if (localPilot()) return;
  // Never send wedding photos to a public catalog bucket.
  if (getStorageDriver() !== "local" &&
      (getStorageDriver() !== "b2" || process.env.YARROW_PRIVATE_B2 !== "true")) {
    throw Error("Private storage not configured");
  }
}

export async function fetchOriginal(grant: string, bytes: number, etag: string, request = fetch) {
  const url = new URL(grant);
  const region = process.env.YARROW_B2_REGION;
  const bucket = process.env.YARROW_B2_BUCKET;
  if (!region || !bucket || url.origin !== (localPilot() ? "http://127.0.0.1:59000" : `https://s3.${region}.backblazeb2.com`) ||
      url.username || url.password || !url.pathname.startsWith(`/${bucket}/`) ||
      !url.searchParams.has("X-Amz-Signature") || !Number.isSafeInteger(bytes) ||
      bytes <= 0 || bytes > PHOTO_MAX_BYTES) throw Error("Invalid original");
  const response = await request(url, { headers: { "If-Match": etag }, redirect: "error",
    cache: "no-store", signal: AbortSignal.timeout(45000) });
  if (!response.ok || !response.body || response.headers.get("etag") !== etag ||
      Number(response.headers.get("content-length")) !== bytes) {
    await response.body?.cancel();
    throw Error("Original unavailable");
  }
  const reader = response.body.getReader();
  const buffer = Buffer.alloc(bytes);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes) {
      await reader.cancel();
      throw Error("Unexpected length");
    }
    buffer.set(value, offset);
    offset += value.length;
  }
  if (offset !== bytes) throw Error("Incomplete original");
  return buffer;
}

export async function inspectOriginal(buffer: Buffer) {
  const input = sharp(buffer, { limitInputPixels: 80_000_000, failOn: "warning" });
  const meta = await input.metadata();
  if (!["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) !== 1 ||
      Math.min(meta.width, meta.height) < 200) throw Error("Unsupported image");
  // Decode before accepting. Store the source bytes intact, including orientation.
  await input.rotate().resize(1, 1).toBuffer();
  const rotated = (meta.orientation ?? 1) >= 5;
  return { width: rotated ? meta.height : meta.width, height: rotated ? meta.width : meta.height,
    mime: "image/" + meta.format };
}

export async function importArtwork(reference: string, grant: string, bytes: number, etag: string) {
  requirePrivateStorage();
  const db = prisma.yarrowArtwork;
  const existing = await db.findUnique({ where: { reference } });
  if (existing) {
    if (existing.state !== "READY" || existing.reservedAt) return null;
    return db.update({ where: { reference, state: "READY", reservedAt: null },
      data: { expiresAt: expiry() }, select: fields });
  }
  const buffer = await fetchOriginal(grant, bytes, etag);
  const { width, height, mime } = await inspectOriginal(buffer);
  const key = (localPilot() ? "private/yarrow/pilot/" : "private/yarrow/") + randomUUID();
  // Claim the unique reference before writing. A crash leaves a sweepable row.
  const row = await db.create({ data: { reference, key, width, height, bytes,
    expiresAt: new Date(Date.now() + 15 * 60000) } });
  try {
    await putObject(key, buffer, mime);
  } catch {
    await db.update({ where: { id: row.id }, data: { expiresAt: new Date() } });
    await pruneArtwork(row.id);
    throw Error("Import failed");
  }
  return db.update({ where: { id: row.id, state: "STAGING" },
    data: { state: "READY", expiresAt: expiry() }, select: fields });
}

export async function pruneArtwork(id?: string) {
  requirePrivateStorage();
  const db = prisma.yarrowArtwork;
  const where = { id, reservedAt: null, expiresAt: { lte: new Date() },
    state: { in: ["STAGING", "READY", "DELETING"] } };
  const rows = await db.findMany({ where, take: 100, orderBy: { expiresAt: "asc" } });
  let deleted = 0;
  for (const row of rows) {
    if (!row.key.startsWith("private/yarrow/") || localPilot() !== row.key.startsWith("private/yarrow/pilot/")) continue;
    const claim = await db.updateMany({ where: { ...where, id: row.id }, data: { state: "DELETING" } });
    if (!claim.count) continue;
    await deleteObject(row.key);
    deleted += (await db.deleteMany({ where: { id: row.id, state: "DELETING", reservedAt: null } })).count;
  }
  return deleted;
}
