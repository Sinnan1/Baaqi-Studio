import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { sandboxSession } from "@/lib/safepay";

export async function POST(request: Request) {
  try {
    const { orderCode, openCard } = z.object({
      orderCode: z.string().regex(/^BQ-\d{4}-[A-Z0-9]{6}$/),
      openCard: z.boolean().default(false),
    }).parse(await parseJsonBody(request));
    const result = await sandboxSession(orderCode, openCard, new URL(request.url).origin);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
