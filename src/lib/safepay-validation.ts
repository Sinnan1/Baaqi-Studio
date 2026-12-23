import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export function validSignature(body: Uint8Array, signature: string | null, secret: string) {
  if (!secret || !signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const expected = createHmac("sha512", secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export const trackerToken = z.string().regex(/^track_[a-zA-Z0-9_-]+$/);
export const reportSchema = z.object({
  token: trackerToken,
  state: z.string(),
  environment: z.literal("sandbox"),
  client: z.object({ api_key: z.string() }),
  intent: z.string(),
  purchase_totals: z.object({
    quote_amount: z.object({ currency: z.literal("PKR"), amount: z.number().int() }),
  }),
});

export function checkReport(data: unknown, expected: {
  tracker: string; merchant: string; amountPkr: number; method: string;
}) {
  const result = reportSchema.safeParse(data);
  if (!result.success) return "mismatch";
  const report = result.data;
  if (report.token !== expected.tracker ||
      report.client.api_key !== expected.merchant ||
      report.intent !== expected.method ||
      report.purchase_totals.quote_amount.amount !== expected.amountPkr * 100) {
    return "mismatch";
  }
  return report.state === "TRACKER_ENDED" ? "paid" : "pending";
}
