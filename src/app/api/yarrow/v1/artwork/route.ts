import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { importArtwork } from "@/lib/yarrow-artwork";
import { PHOTO_MAX_BYTES } from "@/lib/photo-limit";

const schema = z.object({
  reference: z.string().regex(/^[a-f0-9]{64}$/),
  grant: z.string().max(8192),
  etag: z.string().min(1).max(256),
  bytes: z.number().int().positive().max(PHOTO_MAX_BYTES),
}).strict();

export async function POST(request: Request) {
  const secret = process.env.YARROW_IMPORT_TOKEN?.trim();
  if (!secret) return new Response(null, { status: 404 });
  const auth = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
    return new Response(null, { status: 401 });
  }
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400 });
  try {
    const { reference, grant, bytes, etag } = body.data;
    const artwork = await importArtwork(reference, grant, bytes, etag);
    if (!artwork) return new Response(null, { status: 409 });
    return Response.json(artwork, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Never log an upstream exception containing a signed object URL.
    return new Response(null, { status: 503 });
  }
}
