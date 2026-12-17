import { NextResponse } from "next/server";
import { apiErrorMessage, backendApiUrl, sessionCookieName, sessionCookieOptions } from "@/lib/server-auth";

type LoginResponse = { token: string; expiresAt: string; account: { id: number; email: string; fullName: string; role: "ADMIN" | "MANAGER" | "LECTURER" } };

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { credential?: unknown } | null;
  if (!body || typeof body.credential !== "string" || !body.credential) {
    return NextResponse.json({ error: "Google credential không hợp lệ." }, { status: 400 });
  }

  try {
    const upstream = await fetch(backendApiUrl("/api/v1/auth/google"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential: body.credential }),
      cache: "no-store",
    });
    const payload = await upstream.json().catch(() => ({ error: "Không thể đọc phản hồi đăng nhập." }));
    if (!upstream.ok) {
      return NextResponse.json({ error: apiErrorMessage(payload, "Đăng nhập Google chưa thành công.") }, { status: upstream.status });
    }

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
