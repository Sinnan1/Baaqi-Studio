import { authorized, batch, recordEvents } from "@/lib/partner-events";

let active = 0;
export async function POST(request: Request, context: { params: Promise<{ partner: string }> }) {
  const { partner } = await context.params;
  if (!authorized(partner, request.headers.get("authorization"))) return new Response(null, { status: 404 });
  if (active >= 2) return new Response(null, { status: 429 });
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 16384) return new Response(null, { status: 413 });
  active++;
  try {
    const input = batch.safeParse(await request.json().catch(() => null));
    if (!input.success) return new Response(null, { status: 400 });
    await recordEvents(partner, input.data);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  } finally {
    active--;
  }
}
