import crypto from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

export const SESSION_COOKIE = "baaqi_admin_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AdminSession {
  sub: string;
  email: string;
  exp: number;
}

function sessionSecret(): string {
  const configured = process.env.SESSION_SECRET;
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV !== "production") {
    return "baaqi-local-dev-session-secret-change-me";
  }
  throw new Error("SESSION_SECRET is not configured (must be at least 16 characters)");
}

export function hmacHex(value: string): string {
  return crypto.createHmac("sha256", sessionSecret()).update(value).digest("hex");
}

export function safeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${key}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  if (stored.startsWith("scrypt$")) {
    const parts = stored.split("$");
    if (parts.length !== 3) return false;
    const [, salt, keyHex] = parts;
    const expected = Buffer.from(keyHex, "hex");
    if (expected.length === 0) return false;
    const actual = crypto.scryptSync(password, salt, expected.length);
    return crypto.timingSafeEqual(expected, actual);
  }
  return safeEqualStrings(password, stored);
}

export function buildSessionToken(admin: { id: string; email: string }): string {
  const payload: AdminSession = {
    sub: admin.id,
    email: admin.email,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = hmacHex(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token?: string | null): AdminSession | null {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  let expected: string;
  try {
    expected = hmacHex(encoded);
  } catch {
    return null;
  }
  if (!safeEqualStrings(signature, expected)) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as AdminSession;
    if (!payload?.sub || !payload?.email || typeof payload.exp !== "number") {
      return null;
    }
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  return (await getAdminSession()) !== null;
}

export async function setAdminSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Verify admin credentials against the AdminUser table. If the table has no
 * matching user yet, bootstrap one from ADMIN_EMAIL / ADMIN_PASSWORD on first
 * successful login.
 */
export async function verifyAdminLogin(
  emailInput: string,
  password: string
): Promise<{ ok: true; admin: { id: string; email: string } } | { ok: false; error: string }> {
  const email = emailInput.trim().toLowerCase();
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD;

  const existing = await prisma.adminUser.findUnique({ where: { email } });
  if (existing) {
    return verifyPassword(password, existing.passwordHash)
      ? { ok: true, admin: { id: existing.id, email: existing.email } }
      : { ok: false, error: "Invalid email or password." };
  }

  if (
    envEmail &&
    envPassword &&
    envEmail === email &&
    safeEqualStrings(password, envPassword)
  ) {
    if (process.env.NODE_ENV === "production" && envPassword === "change-this-before-launch") {
      return {
        ok: false,
        error: "ADMIN_PASSWORD is still the placeholder. Set a real password first.",
      };
    }
    const created = await prisma.adminUser.create({
      data: {
        email,
        name: "Studio Admin",
        passwordHash: hashPassword(password),
      },
    });
    return { ok: true, admin: { id: created.id, email: created.email } };
  }

  return { ok: false, error: "Invalid email or password." };
}

/** Capability token for a private uploaded artwork preview. */
export function signUploadToken(uploadId: string): string {
  return hmacHex(`upload-preview:${uploadId}`).slice(0, 32);
}

export function verifyUploadToken(uploadId: string, token: string | null): boolean {
  if (!token) return false;
  try {
    return safeEqualStrings(token, signUploadToken(uploadId));
  } catch {
    return false;
  }
}
