import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { connection, type NextRequest } from "next/server";
import { getObject, isCatalogKey, readObjectBuffer } from "@/lib/storage";
import sharp from "sharp";

const variants = ["swatch", "studio", "detail"] as const;
type Variant = typeof variants[number];
type Textures = Record<Variant, Buffer>;
const cache = new Map<string, Promise<Textures>>();
const waiting: Array<() => void> = [];
let active = 0;

async function render(key: string, id: string): Promise<Textures> {
  if (active >= 4) {
    if (waiting.length >= 48) throw Error("Busy");
    await new Promise<void>(resolve => waiting.push(resolve));
  } else active++;
  try {
    const dir = process.env.YARROW_LOCAL_PILOT === "1" && process.env.NODE_ENV === "development"
      ? path.resolve(process.env.LOCAL_STORAGE_DIR!, "rail-cache") : null;
    const file = (variant: Variant) => path.join(dir!, createHash("sha256").update(id + variant + "-v1").digest("hex") + ".webp");
    if (dir) {
      try {
        const [swatch, studio, detail] = await Promise.all(variants.map(v => readFile(file(v))));
        return {swatch, studio, detail};
      } catch { /* A missing derivative is rebuilt from the catalog. */ }
    }
    const source = await readObjectBuffer(key);
    if (!source) throw Error("Missing rail");
    const resize = (width: number, quality: number, height?: number) =>
      sharp(source).resize({ width, height, withoutEnlargement: true }).webp({ quality }).toBuffer();
    const [swatch, studio, detail] = await Promise.all([
      resize(144, 82, 96), resize(960, 85), resize(2048, 92),
    ]);
    const output = { swatch, studio, detail };
    if (dir) {
      try {
        await mkdir(dir, {recursive:true});
        await Promise.all(variants.map(async v => {
          const temp = file(v) + "." + crypto.randomUUID();
          await writeFile(temp, output[v]);
          await rename(temp, file(v));
        }));
      } catch { /* A full local disk must not break a valid response. */ }
    }
    return output;
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

function textures(key: string, version: string) {
  const id = key + "?" + (version || Math.floor(Date.now() / 300000));
  const hit = cache.get(id);
  if (hit) return hit;
  const job = render(key, id);
  if (cache.size >= 64) cache.delete(cache.keys().next().value!);
  cache.set(id, job);
  job.catch(() => { if (cache.get(id) === job) cache.delete(id); });
  return job;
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

  const variant = request.nextUrl.searchParams.get("preview") as Variant;
  if (variants.includes(variant) && /^frames\/[^/]+\/rail\.png$/.test(key)) {
    const version = request.nextUrl.searchParams.get("v") ?? "";
    try {
      const bytes = (await textures(key, version.slice(0, 64)))[variant];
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
