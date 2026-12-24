import { connection, type NextRequest } from "next/server";
import { getObject, isCatalogKey, readObjectBuffer } from "@/lib/storage";
import sharp from "sharp";

// Fixed size, catalog rails only. Keep a bounded set of small WebPs per process.
const swatches = new Map<string, { expires: number; bytes: Promise<Buffer | null> }>();
let renders = 0;
async function swatch(key: string, version: string) {
  const id = key + "?" + version;
  const hit = swatches.get(id);
  if (hit && hit.expires > Date.now()) return hit.bytes;
  if (renders >= 8) throw Error("Busy");
  renders++;
  const bytes = readObjectBuffer(key).then(source => source ?
    sharp(source).resize(144, 96, { fit: "cover" }).webp({ quality: 82 }).toBuffer() : null);
  if (swatches.size >= 128) swatches.delete(swatches.keys().next().value!);
  swatches.set(id, { bytes, expires: Date.now() + 300000 });
  try {
    const result = await bytes;
    if (!result) swatches.delete(id);
    return result;
  } catch (error) {
    swatches.delete(id);
    throw error;
  } finally {
    renders--;
  }
}

function toBody(body: ReadableStream<Uint8Array> | Buffer): BodyInit {
  if (Buffer.isBuffer(body)) {
    return new Uint8Array(body);
  }
  return body as unknown as BodyInit;
}

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ key: string[] }> }
) {
  await connection();
  const { key: segments } = await ctx.params;
  const key = (segments ?? []).join("/");

  if (
    !key ||
    key.includes("..") ||
    !isCatalogKey(key)
  ) {
    return new Response("Not found", { status: 404 });
  }

  if (request.nextUrl.searchParams.get("preview") === "swatch" && /^frames\/[^/]+\/rail\.png$/.test(key)) {
    const version = request.nextUrl.searchParams.get("v") ?? "";
    try {
      const bytes = await swatch(key, version.slice(0, 64));
      if (!bytes) return new Response(null, { status: 404 });
      return new Response(new Uint8Array(bytes), { headers: {
        "Content-Type": "image/webp",
        "Cache-Control": version ? "public, max-age=31536000, immutable" : "public, max-age=300",
      } });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  try {
    const obj = await getObject(key);
    if (!obj) return new Response("Not found", { status: 404 });
    const headers = new Headers({
      "Content-Type": obj.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    if (obj.contentLength) {
      headers.set("Content-Length", String(obj.contentLength));
    }
    return new Response(toBody(obj.body), { status: 200, headers });
  } catch (error) {
    console.error("[media] failed to serve", key, error);
    return new Response("Not found", { status: 404 });
  }
}
