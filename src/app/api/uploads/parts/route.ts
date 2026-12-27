import { randomUUID } from "node:crypto";
import { z } from "zod";
import { hmacHex, safeEqualStrings } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/http";
import { PHOTO_MAX_BYTES } from "@/lib/photo-limit";
import { PART } from "@/lib/transfer-size";
import { createPresignedPutUrl, deleteObject, isLocalStorageDriver, putObject, readObjectBuffer } from "@/lib/storage";
import { previousReceipt, saveArtwork } from "@/lib/save-artwork";

const MAX_CONTROL = 8192;
const starts = new Map<string, { count: number; reset: number }>();

function allowStart(request: Request) {
  // Trust forwarded headers only behind an ingress that overwrites them.
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  if (starts.size >= 4096) {
    for (const [key, value] of starts) if (value.reset <= now) starts.delete(key);
    if (!starts.has(ip) && starts.size >= 4096) return false;
  }
  const current = starts.get(ip);
  if (!current || current.reset <= now) {
    starts.set(ip, { count: 1, reset: now + 60000 });
    return true;
  }
  return ++current.count <= 36;
}

async function control(request: Request) {
  const tooLarge = () => new ApiError("Transfer control body too large.", 413);
  if (Number(request.headers.get("content-length")) > MAX_CONTROL) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError("Expected transfer JSON.", 400);
  const bytes = Buffer.alloc(MAX_CONTROL);
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > MAX_CONTROL) {
      await reader.cancel();
      throw tooLarge();
    }
    bytes.set(value, offset);
    offset += value.length;
  }
  try {
    const body = JSON.parse(bytes.toString("utf8", 0, offset));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch { /* normalized below */ }
  throw new ApiError("Expected transfer JSON.", 400);
}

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
    const body = await control(request);
    if (body.action === "start") {
      if (!allowStart(request)) return Response.json({ error: "Too many uploads. Retry in a minute." },
        { status: 429, headers: { "Retry-After": "60" } });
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
    const existing = await previousReceipt(t.id);
    if (existing) return existing;
    const name = z.string().min(1).max(180).parse(body.name);
    const buffer = Buffer.alloc(t.size);
    for (let start = 0; start < keys.length; start += 3) {
      const batch = await Promise.all(keys.slice(start, start + 3).map(readObjectBuffer));
      for (const [offset, part] of batch.entries()) {
        const i = start + offset;
        if (!part || part.length !== length(t, i)) {
          // Another finish may have committed and removed the temporary objects.
          return await previousReceipt(t.id) ?? Response.json({ missing: i }, { status: 409 });
        }
        part.copy(buffer, i * PART);
      }
    }
    const result = await saveArtwork(buffer, name, t.id);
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
