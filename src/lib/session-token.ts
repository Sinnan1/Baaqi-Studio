export const SESSION_COOKIE = "baaqi_admin_session";

export interface AdminSessionPayload {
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
  throw new Error(
    "SESSION_SECRET is not configured (must be at least 16 characters)"
  );
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Web Crypto friendly HMAC verification used by proxy.ts. Keeps the proxy
 * bundle free of Prisma / database imports.
 */
export async function verifySessionTokenEdge(
  token?: string | null
): Promise<AdminSessionPayload | null> {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  let expected: string;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(sessionSecret()),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sig = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(encoded)
    );
    expected = toHex(sig);
  } catch {
    return null;
  }
  if (expected.length !== signature.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  if (diff !== 0) return null;
  try {
    const json = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(json) as AdminSessionPayload;
    if (
      !payload?.sub ||
      !payload?.email ||
      typeof payload.exp !== "number" ||
      payload.exp < Date.now()
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
