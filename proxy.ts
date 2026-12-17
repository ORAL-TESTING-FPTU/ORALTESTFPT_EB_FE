import { NextResponse, type NextRequest } from "next/server";

const sessionCookie = "oralbank_session";
const subjectCookie = "oralbank_subject";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const token = request.cookies.get(sessionCookie)?.value;

  if (pathname === "/question-tags") return NextResponse.redirect(new URL("/question-configurations", request.url));
  if (/^\/subject-management\/\d+\/?$/.test(pathname)) return NextResponse.redirect(new URL("/subject-management", request.url));

  const protectedRoute = pathname === "/" || ["/workspace", "/questions", "/exam-forms", "/subjects", "/templates", "/question-formats", "/question-configurations", "/question-tags", "/subject-management", "/semesters", "/lecturer-assignments", "/topics", "/users", "/activity", "/settings", "/clients", "/usage"].some((route) => pathname === route || pathname.startsWith(`${route}/`));
  const systemRoute = ["/question-formats", "/question-configurations", "/question-tags", "/subject-management", "/semesters", "/lecturer-assignments", "/users", "/activity", "/settings", "/clients", "/usage"].some((route) => pathname === route || pathname.startsWith(`${route}/`));
  if (protectedRoute && !token) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // The subject list lives in the workspace picker and each subject's page is its overview.
  if (pathname === "/subjects" || pathname.startsWith("/subjects/")) {
    const subjectId = pathname.match(/^\/subjects\/(\d+)\/?$/)?.[1];
    if (!subjectId) return NextResponse.redirect(new URL("/workspace", request.url));
    const response = NextResponse.redirect(new URL("/", request.url));
    response.cookies.set(subjectCookie, subjectId, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
    return response;
  }

  if (protectedRoute && !systemRoute && pathname !== "/" && pathname !== "/workspace" && !request.cookies.get(subjectCookie)?.value) {
    // Workspace resolves to the root subject picker; keep the requested route for after selection.
    const destination = new URL("/workspace", request.url);
    destination.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(destination);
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

export const config = { matcher: ["/", "/workspace/:path*", "/questions/:path*", "/exam-forms/:path*", "/subjects/:path*", "/templates/:path*", "/question-formats/:path*", "/question-configurations/:path*", "/question-tags/:path*", "/subject-management/:path*", "/semesters/:path*", "/lecturer-assignments/:path*", "/topics/:path*", "/users/:path*", "/activity/:path*", "/settings/:path*", "/clients/:path*", "/usage/:path*", "/api/v1/:path*"] };
