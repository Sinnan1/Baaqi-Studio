import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAdminSession, type AdminSession } from "@/lib/auth";
import { ImageValidationError } from "@/lib/image";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function jsonError(
  message: string,
  status = 400,
  extra?: Record<string, unknown>
) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

export async function requireAdminApi(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) throw new ApiError("Admin sign-in required.", 401);
  return session;
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError) {
    return jsonError(error.message, error.status);
  }
  if (error instanceof ImageValidationError) {
    return jsonError(error.message, 400);
  }
  if (error instanceof ZodError) {
    return jsonError(error.issues[0]?.message ?? "Invalid request.", 422, {
      issues: error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
  }
  const prismaCode = (error as { code?: string } | null)?.code;
  if (prismaCode === "P2002") {
    return jsonError("A record with that unique value already exists.", 409);
  }
  if (prismaCode === "P2025") {
    return jsonError("Record not found.", 404);
  }
  console.error("[api] Unhandled error:", error);
  return jsonError("Something went wrong. Please try again.", 500);
}

export function parseJsonBody(request: Request): Promise<unknown> {
  return request.json().catch(() => {
    throw new ApiError("Request body must be valid JSON.", 400);
  });
}
