import { handleApiError } from "@/lib/http";
import { receiveWebhook } from "@/lib/safepay";

export async function POST(request: Request) {
  try {
    await receiveWebhook(request);
    return Response.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
