import { connection, NextResponse } from "next/server";
import { configured } from "@/lib/safepay";
import { shippingRates } from "@/lib/payments";

export async function GET() {
  await connection();
  return NextResponse.json({
    ok: true,
    shipping: shippingRates(),
    sandbox: configured(),
  });
}
