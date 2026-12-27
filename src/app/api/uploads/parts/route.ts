import { randomUUID } from "node:crypto";
import { z } from "zod";
import { hmacHex, safeEqualStrings } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/http";
import { PHOTO_MAX_BYTES } from "@/lib/photo-limit";
import { PART } from "@/lib/transfer-size";
import { createPresignedPutUrl, deleteObject, isLocalStorageDriver, putObject, readObjectBuffer } from "@/lib/storage";
import { saveArtwork } from "@/lib/save-artwork";

const ticket = z.object({
  id: z.uuid(), size: z.number().int().positive().max(PHOTO_MAX_BYTES),
  expires: z.number().int(), signature: z.string().length(64),
});
type Ticket = z.infer<typeof ticket>;
function sign(t: Omit<Ticket, "signature">) {
  return hmacHex(["photo-parts-v1", t.id, t.size, t.expires].join(":"));
}
function check(t: Ticket) {
  if (!safeEqualStrings(sign(t), t.signature) || Date.now() >= t.expires)
    throw new ApiError("Transfer expired. Retry the photo.", 403);
}
function key(t: Ticket, index: number) {
  if (!Number.isInteger(index) || index < 0 || index * PART >= t.size)
    throw new ApiError("Invalid part.", 400);
  return "private/transfers/" + t.id + "/" + index;
}
const length = (t: Ticket, i: number) => Math.min(PART, t.size - PART * i);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (body.action === "start") {
      const data = { id: randomUUID(), size: ticket.shape.size.parse(body.size), expires: Date.now() + 86400000 };
      return Response.json({ ticket: { ...data, signature: sign(data) } });
    }
    const t = ticket.parse(body.ticket);
    check(t);
    if (body.action === "sign") {
      const path = key(t, body.index);
      return Response.json({ url: isLocalStorageDriver() ? null :
        await createPresignedPutUrl(path, "application/octet-stream", 600, length(t, body.index)) });
    }
    const keys = Array.from({ length: Math.ceil(t.size / PART) }, (_, i) => key(t, i));
    const clean = () => Promise.allSettled(keys.map(deleteObject));
    if (body.action === "cancel") {
      await clean();
      return Response.json({ ok: true });
    }
    if (body.action !== "finish") throw new ApiError("Unknown transfer action.", 400);
    const buffer = Buffer.alloc(t.size);
    for (const [i, path] of keys.entries()) {
      const part = await readObjectBuffer(path);
      if (!part || part.length !== length(t, i)) return Response.json({ missing: i }, { status: 409 });
      part.copy(buffer, i * PART);
    }
    const result = await saveArtwork(buffer, z.string().min(1).max(180).parse(body.name));
    await clean();
    return result;
  } catch (error) { return handleApiError(error); }
}

// Same-origin fallback for local storage and browsers where bucket CORS blocks PUT.
export async function PUT(request: Request) {
  try {
    const t = ticket.parse(JSON.parse(request.headers.get("x-transfer") || "{}"));
    check(t);
    const i = Number(request.headers.get("x-part"));
    const path = key(t, i);
    if (Number(request.headers.get("content-length")) !== length(t, i))
      throw new ApiError("Incorrect part length.", 400);
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length !== length(t, i)) throw new ApiError("Incomplete part.", 400);
    await putObject(path, bytes, "application/octet-stream");
    return Response.json({ ok: true });
  } catch (error) { return handleApiError(error); }
}
