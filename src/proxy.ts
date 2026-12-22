import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionTokenEdge } from "@/lib/session-token";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Retired design tool — keep the route from leaking into the public site.
  if (pathname === "/font-lab" || pathname.startsWith("/font-lab/")) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  // Only the login page and login/logout APIs are reachable without a session.
  if (pathname === "/admin/login" || pathname === "/api/admin/login") {
    if (pathname === "/admin/login") {
      const session = await verifySessionTokenEdge(
        request.cookies.get(SESSION_COOKIE)?.value
      );
      if (session) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
    }
    return NextResponse.next();
  }

  const session = await verifySessionTokenEdge(
    request.cookies.get(SESSION_COOKIE)?.value
  );
  if (session) return NextResponse.next();

  if (pathname.startsWith("/api/admin")) {
    return NextResponse.json(
      { ok: false, error: "Admin sign-in required." },
      { status: 401 }
    );
  }

  const loginUrl = new URL("/admin/login", request.url);
  const next = `${pathname}${search}`;
  if (next && next !== "/admin") loginUrl.searchParams.set("next", next);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/api/admin/:path*",
    "/font-lab",
    "/font-lab/:path*",
  ],
};
