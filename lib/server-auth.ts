export const sessionCookieName = "oralbank_session";

export function backendApiUrl(path: string) {
  const target = (process.env.API_PROXY_TARGET ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${target}${path.startsWith("/") ? path : `/${path}`}`;
}

export function apiErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "string" && payload.trim()) return payload.trim();
  if (!payload || typeof payload !== "object") return fallback;

  const record = payload as Record<string, unknown>;
  for (const key of ["error", "message", "detail"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (value && typeof value === "object") {
      const nested = apiErrorMessage(value, "");
      if (nested) return nested;
    }
  }
  return fallback;
}

/** Keep unauthenticated login requests on the same Next proxy path as the rest of the FE API calls. */
export function apiProxyUrl(request: Request, path: string) {
  return new URL(path.startsWith("/") ? path : `/${path}`, request.url);
}

/** Forward only the session cookie to the same-origin API proxy, not unrelated browser cookies. */
export function sessionCookieHeader(request: Request) {
  const cookie = request.headers.get("cookie");
  const session = cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${sessionCookieName}=`));
  return session ?? null;
}

export function sessionCookieOptions(expiresAt?: string | Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    ...(expiresAt ? { expires: new Date(expiresAt) } : {}),
  };
}
