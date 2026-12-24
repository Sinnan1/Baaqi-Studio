import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "./db";

const ref = z.string().regex(/^[a-f0-9]{64}$/);
const code = z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/);
const signal = z.object({
  id: z.string().uuid(),
  event: z.enum(["frame_opened", "preview_ready", "catalog_error", "preview_error",
    "moulding_selected", "size_selected", "cart_added", "cart_updated", "cart_removed",
    "buy_now", "transfer_error", "checkout_started", "quote_ready", "quote_error",
    "pay_clicked", "checkout_error", "payment_handoff", "checkout_submitted"]),
  occurred_at: z.string().datetime(),
  device: z.enum(["desktop", "mobile"]).optional(),
  moulding: code.optional(), size: code.optional(), quantity: z.number().int().min(1).max(999).optional(),
  checkout_hash: ref.optional(),
}).strict().refine(v => (v.event === "checkout_submitted") === !!v.checkout_hash);
export const batch = z.object({
  session_id: ref, account_ref: ref.nullable(), gallery_ref: ref.optional(),
  creator_ref: ref.optional(), photo_ref: ref.optional(), events: z.array(signal).min(1).max(20),
}).strict();

export function authorized(partner: string, authorization: string | null) {
  if (!/^[a-z][a-z0-9]{0,39}$/.test(partner)) return false;
  const secret = process.env["PARTNER_EVENTS_" + partner.toUpperCase()]?.trim();
  if (!secret || secret.length < 32) return false;
  const actual = Buffer.from(authorization ?? "");
  const expected = Buffer.from("Bearer " + secret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function recordEvents(partner: string, input: z.infer<typeof batch>) {
  const { events, ...context } = input;
  const rows = events.map(event => ({ ...context, ...event }));
  return prisma.$executeRaw`
    INSERT INTO "PartnerEvent" (partner,id,session_id,account_ref,gallery_ref,creator_ref,
      photo_ref,event,device,moulding,size,quantity,checkout_hash,occurred_at)
    SELECT ${partner}, id, session_id, account_ref, gallery_ref, creator_ref,
      photo_ref,event,device,moulding,size,quantity,checkout_hash,
      CASE WHEN occurred_at BETWEEN now() - interval '1 day' AND now() + interval '1 minute'
           THEN occurred_at ELSE now() END
    FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS r(
      id uuid, session_id text, account_ref text, gallery_ref text, creator_ref text,
      photo_ref text, event text, device text, moulding text, size text, quantity integer,
      checkout_hash text, occurred_at timestamptz)
    ON CONFLICT (partner,id) DO NOTHING`;
}
