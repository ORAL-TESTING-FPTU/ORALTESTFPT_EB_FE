import { NextResponse } from "next/server";
import { apiProxyUrl, sessionCookieHeader, sessionCookieName, sessionCookieOptions } from "@/lib/server-auth";

type QuickRole = "ADMIN" | "MANAGER";
type LoginResponse = {
  token: string;
  expiresAt: string;
  account: { id: number; email: string; fullName: string; role: QuickRole };
};

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Đăng nhập nhanh chỉ được bật trong môi trường dev." }, { status: 404 });
  }

  const body = await request.json().catch(() => null) as { role?: unknown } | null;
  if (body?.role !== "ADMIN" && body?.role !== "MANAGER") {
    return NextResponse.json({ error: "Role đăng nhập nhanh không hợp lệ." }, { status: 400 });
  }

  const role = body.role as QuickRole;
  const prefix = `QUICK_LOGIN_${role}`;
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!email || !password) {
    return NextResponse.json({ error: `Chưa cấu hình tài khoản đăng nhập nhanh cho role ${role}.` }, { status: 503 });
  }

  try {
    const headers = new Headers({ "Content-Type": "application/json" });
    const sessionCookie = sessionCookieHeader(request);
    if (sessionCookie) headers.set("cookie", sessionCookie);
    const upstream = await fetch(apiProxyUrl(request, "/api/v1/auth/login"), {
      method: "POST",
      headers,
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
    const payload = await upstream.json().catch(() => null) as LoginResponse | { error?: string } | null;
    if (!upstream.ok) {
      return NextResponse.json({ error: payload && "error" in payload ? payload.error : "Tài khoản role này không đăng nhập được." }, { status: upstream.status });
    }

    const session = payload as LoginResponse;
    if (!session.token || !session.account || !session.expiresAt) {
      return NextResponse.json({ error: "Phản hồi đăng nhập từ BE không hợp lệ." }, { status: 502 });
    }
    if (session.account.role !== role) {
      return NextResponse.json({ error: "Tài khoản cấu hình không thuộc role đã chọn." }, { status: 403 });
    }

    const response = NextResponse.json({ account: session.account, expiresAt: session.expiresAt });
    response.cookies.set(sessionCookieName, session.token, sessionCookieOptions(session.expiresAt));
    return response;
  } catch {
    return NextResponse.json({ error: "Không kết nối được với máy chủ đăng nhập." }, { status: 502 });
  }
}
