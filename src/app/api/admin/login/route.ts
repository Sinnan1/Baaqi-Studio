import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSessionToken,
  setAdminSessionCookie,
  verifyAdminLogin,
} from "@/lib/auth";
import { handleApiError, jsonError, parseJsonBody } from "@/lib/http";

const loginSchema = z.object({
  email: z.string().trim().email("Enter the admin email address."),
  password: z.string().min(1, "Enter the admin password."),
});

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await parseJsonBody(request));
    const result = await verifyAdminLogin(body.email, body.password);
    if (!result.ok) {
      return jsonError(result.error, 401);
    }
    const token = buildSessionToken(result.admin);
    await setAdminSessionCookie(token);
    return NextResponse.json({
      ok: true,
      admin: { email: result.admin.email },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
