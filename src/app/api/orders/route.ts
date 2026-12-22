import { NextResponse } from "next/server";
import { createOrderFromBag } from "@/lib/orders";
import { handleApiError, parseJsonBody } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const result = await createOrderFromBag(body);
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
