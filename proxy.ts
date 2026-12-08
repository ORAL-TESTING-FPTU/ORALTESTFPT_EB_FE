import { NextResponse, type NextRequest } from "next/server";

const sessionCookie = "oralbank_session";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const token = request.cookies.get(sessionCookie)?.value;

  const protectedRoute = pathname === "/" || ["/questions", "/exam-forms", "/subjects", "/templates", "/topics", "/users", "/activity", "/settings"].some((route) => pathname === route || pathname.startsWith(`${route}/`));
  if (protectedRoute && !token) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (pathname.startsWith("/api/v1/")) {
    const apiTarget = (process.env.API_PROXY_TARGET ?? "http://localhost:3000").replace(/\/+$/, "");
    const headers = new Headers(request.headers);
    if (token) headers.set("authorization", `Bearer ${token}`);
    else headers.delete("authorization");
    const destination = new URL(`${pathname}${request.nextUrl.search}`, apiTarget);
    return NextResponse.rewrite(destination, { request: { headers } });
  }

  return NextResponse.next();
}

export const config = { matcher: ["/", "/questions/:path*", "/exam-forms/:path*", "/subjects/:path*", "/templates/:path*", "/topics/:path*", "/users/:path*", "/activity/:path*", "/settings/:path*", "/api/v1/:path*"] };
