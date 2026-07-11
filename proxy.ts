import { NextRequest, NextResponse } from "next/server";
const SESSION_COOKIE = "dy_admin_session";

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/admin/login") return NextResponse.next();
  if (!request.cookies.has(SESSION_COOKIE)) {
    if (request.nextUrl.pathname.startsWith("/api/") || request.nextUrl.pathname.startsWith("/inventory-api/")) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/inventory/:path*", "/inventory-api/:path*"] };
