import { NextResponse, type NextRequest } from "next/server";
import { backendApiUrl, sessionCookieName, sessionCookieOptions, sessionTokenFromRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const token = sessionTokenFromRequest(request);
  if (!token) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    const upstream = await fetch(backendApiUrl("/api/v1/auth/me"), {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const payload = await upstream.json().catch(() => ({ error: "Không thể đọc phiên đăng nhập." }));
    const response = NextResponse.json(payload, { status: upstream.status });
    if (upstream.status === 401) response.cookies.set(sessionCookieName, "", { ...sessionCookieOptions(), maxAge: 0 });
    return response;
  } catch {
    return NextResponse.json({ error: "Không kiểm tra được phiên đăng nhập." }, { status: 502 });
  }
}
