import { NextResponse } from "next/server";
import { apiProxyUrl, sessionCookieHeader, sessionCookieName, sessionCookieOptions } from "@/lib/server-auth";

type LoginResponse = { token: string; expiresAt: string; account: { id: number; email: string; fullName: string; role: "ADMIN" | "MANAGER" } };

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Email và mật khẩu không hợp lệ." }, { status: 400 });
  }

  try {
    const headers = new Headers({ "Content-Type": "application/json" });
    const sessionCookie = sessionCookieHeader(request);
    if (sessionCookie) headers.set("cookie", sessionCookie);
    const upstream = await fetch(apiProxyUrl(request, "/api/v1/auth/login"), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const payload = await upstream.json().catch(() => ({ error: "Không thể đọc phản hồi đăng nhập." }));
    if (!upstream.ok) return NextResponse.json(payload, { status: upstream.status });

    const session = payload as LoginResponse;
    if (!session.token || !session.account || !session.expiresAt) {
      return NextResponse.json({ error: "Phản hồi đăng nhập từ BE không hợp lệ." }, { status: 502 });
    }

    const response = NextResponse.json({ account: session.account, expiresAt: session.expiresAt });
    response.cookies.set(sessionCookieName, session.token, sessionCookieOptions(session.expiresAt));
    return response;
  } catch {
    return NextResponse.json({ error: "Không kết nối được với máy chủ đăng nhập." }, { status: 502 });
  }
}
