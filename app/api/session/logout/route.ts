import { NextResponse, type NextRequest } from "next/server";
import { apiProxyUrl, sessionCookieHeader, sessionCookieName, sessionCookieOptions } from "@/lib/server-auth";

export async function POST(request: NextRequest) {
  const cookie = sessionCookieHeader(request);
  let upstreamStatus = 204;

  if (cookie) {
    try {
      const upstream = await fetch(apiProxyUrl(request, "/api/v1/auth/logout"), {
        method: "POST",
        headers: { cookie },
        cache: "no-store",
      });
      if (!upstream.ok && upstream.status !== 401) upstreamStatus = 502;
    } catch {
      upstreamStatus = 502;
    }
  }

  const response = upstreamStatus === 204
    ? new NextResponse(null, { status: 204 })
    : NextResponse.json({ error: "Không thể thu hồi phiên tại BE; cookie đăng nhập đã được xóa." }, { status: upstreamStatus });
  response.cookies.set(sessionCookieName, "", { ...sessionCookieOptions(), maxAge: 0 });
  return response;
}
