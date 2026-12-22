import { connection, type NextRequest } from "next/server";
import { getObject } from "@/lib/storage";

const PUBLIC_PREFIXES = ["frames/", "samples/"];

function toBody(body: ReadableStream<Uint8Array> | Buffer): BodyInit {
  if (Buffer.isBuffer(body)) {
    return new Uint8Array(body);
  }
  return body as unknown as BodyInit;
}

export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ key: string[] }> }
) {
  await connection();
  const { key: segments } = await ctx.params;
  const key = (segments ?? []).join("/");

  if (
    !key ||
    key.includes("..") ||
    !PUBLIC_PREFIXES.some((prefix) => key.startsWith(prefix))
  ) {
    return new Response("Not found", { status: 404 });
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
