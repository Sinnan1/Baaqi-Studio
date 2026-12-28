import { connection, NextResponse } from "next/server";
import { configured } from "@/lib/safepay";
import { readSettings } from "@/lib/studio-settings";

export async function GET() {
  await connection();
  const {values:{shipping,business}} = await readSettings();
  return NextResponse.json({
    ok: true,
    shipping, business,
    sandbox: configured(),
  });
}
