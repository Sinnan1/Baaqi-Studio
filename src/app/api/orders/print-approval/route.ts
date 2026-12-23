import { NextResponse } from "next/server";
import { approvePrint } from "@/lib/orders";
import { handleApiError, parseJsonBody } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const approval = await approvePrint(await parseJsonBody(request));
    return NextResponse.json({ ok: true, approval }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
