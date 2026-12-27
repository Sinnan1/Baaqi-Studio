import fs from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type StorageDriver = "r2" | "b2" | "local";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
};

export function guessContentType(key: string): string {
  const ext = path.extname(key).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET
  );
}

export function getStorageDriver(): StorageDriver {
  const explicit = process.env.STORAGE_DRIVER?.trim().toLowerCase();
  if (explicit === "local" || explicit === "r2" || explicit === "b2") return explicit;
  if (explicit) throw new Error("STORAGE_DRIVER must be local, b2 or r2");
  return isR2Configured() ? "r2" : "local";
}

export function isLocalStorageDriver(): boolean {
  return getStorageDriver() === "local";
}

function usesLocalStorage(key: string) {
  return isLocalStorageDriver() || key.startsWith("private/yarrow/pilot/");
}

function localRoot(): string {
  return process.env.LOCAL_STORAGE_DIR
    ? path.resolve(process.env.LOCAL_STORAGE_DIR)
    : path.join(process.cwd(), ".data", "storage");
}

export function assertSafeKey(key: string): void {
  if (
    !key ||
    key.startsWith("/") ||
    key.includes("\\") ||
    key.includes("..") ||
    !/^[a-zA-Z0-9._/-]+$/.test(key)
  ) {
    throw new Error(`Invalid storage key: ${key}`);
  }
}

function localPath(key: string): string {
  assertSafeKey(key);
  const root = localRoot();
  const full = path.resolve(root, key);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error("Storage key escapes the storage root");
  }
  return full;
}

function getBucket(): string {
  if (getStorageDriver() === "b2") return requiredB2("B2_BUCKET");
  const bucket = process.env.R2_BUCKET;
  if (!bucket) throw new Error("R2_BUCKET is not configured");
  return bucket;
}

function requiredB2(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for Backblaze B2`);
  return value;
}

export function isCatalogKey(key: string): boolean {
  return key.startsWith("frames/") || key.startsWith("samples/");
}

function cacheControl(key: string): string {
  return isCatalogKey(key) ? "public, max-age=31536000, immutable" : "private, no-store";
}

const clients = new Map<StorageDriver, S3Client>();

export function getS3Client(): S3Client {
  const driver = getStorageDriver();
  if (driver === "local") throw new Error("Local storage cannot sign S3 requests");
  const existing = clients.get(driver);
  if (existing) return existing;
  if (driver === "b2") {
    const bucket = getBucket();
    if (!/^[a-z0-9][a-z0-9-]{4,48}[a-z0-9]$/.test(bucket)) {
      throw new Error("Use a dedicated B2 bucket with 6–50 lowercase letters, digits or hyphens");
    }
    const region = requiredB2("B2_REGION");
    const host = `s3.${region}.backblazeb2.com`;
    const endpoint = `https://${host}`;
    const override = process.env.B2_ENDPOINT?.trim().replace(/\/+$/, "");
    if (!/^[a-z0-9-]+$/.test(region) || (override && override !== endpoint && override !== host)) {
      throw new Error("B2_ENDPOINT must match s3.<B2_REGION>.backblazeb2.com");
    }
    const client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: requiredB2("B2_KEY_ID"),
        secretAccessKey: requiredB2("B2_APPLICATION_KEY"),
      },
    });
    clients.set(driver, client);
    return client;
  }
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Cloudflare R2 is not configured (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET)"
    );
  }
  const client = new S3Client({
    region: process.env.R2_REGION || "auto",
    endpoint:
      process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  clients.set(driver, client);
  return client;
}

export async function putObject(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string
): Promise<void> {
  assertSafeKey(key);
  if (!usesLocalStorage(key)) {
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: getBucket(),
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: cacheControl(key),
      })
    );
    return;
  }
  const target = localPath(key);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, body);
}

export interface StoredObject {
  body: ReadableStream<Uint8Array> | Buffer;
  contentType: string;
  contentLength?: number;
}

export async function getObject(key: string): Promise<StoredObject | null> {
  assertSafeKey(key);
  if (!usesLocalStorage(key)) {
    try {
      const res = await getS3Client().send(
        new GetObjectCommand({ Bucket: getBucket(), Key: key })
      );
      if (!res.Body) return null;
      const rawBody = res.Body as unknown as {
        transformToWebStream?: () => ReadableStream<Uint8Array>;
      };
      const body =
        typeof rawBody.transformToWebStream === "function"
          ? rawBody.transformToWebStream()
          : (res.Body as unknown as ReadableStream<Uint8Array>);
      return {
        body,
        contentType: res.ContentType ?? guessContentType(key),
        contentLength: res.ContentLength,
      };
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }
  }
  try {
    const buf = await fs.readFile(localPath(key));
    const stream = new Response(new Uint8Array(buf)).body;
    return {
      body: stream ?? buf,
      contentType: guessContentType(key),
      contentLength: buf.byteLength,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function readObjectBuffer(key: string): Promise<Buffer | null> {
  const obj = await getObject(key);
  if (!obj) return null;
  if (Buffer.isBuffer(obj.body)) return obj.body;
  const ab = await new Response(obj.body).arrayBuffer();
  return Buffer.from(ab);
}

export async function deleteObject(key: string): Promise<void> {
  assertSafeKey(key);
  if (!usesLocalStorage(key)) {
    // A normal B2 delete hides the current key. Retention rules govern prior versions.
    await getS3Client().send(
      new DeleteObjectCommand({ Bucket: getBucket(), Key: key })
    );
    return;
  }
  try {
    await fs.unlink(localPath(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export async function createPresignedPutUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 300,
  contentLength?: number
): Promise<string> {
  assertSafeKey(key);
  return getSignedUrl(
    getS3Client(),
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
      CacheControl: cacheControl(key),
    }),
    { expiresIn: expiresInSeconds, signableHeaders: new Set(["content-type", "cache-control"]) }
  );
}

/**
 * Public URL for an object. With R2 + R2_PUBLIC_BASE_URL the CDN/R2.dev URL is
 * returned; otherwise objects are served through /api/media/<key>.
 */
export function getPublicUrl(key: string, version?: string | number): string {
  const isExternal = /^https?:\/\//.test(key) || key.startsWith("/");
  const base = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, "");
  const raw = isExternal
    ? key
    : getStorageDriver() === "r2" && base
    ? `${base}/${key}`
    : `/api/media/${key}`;
  if (version === undefined || version === null || version === "") return raw;
  return `${raw}${raw.includes("?") ? "&" : "?"}v=${version}`;
}

function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e.name === "NoSuchKey" ||
    e.name === "NotFound" ||
    e.$metadata?.httpStatusCode === 404
  );
}
