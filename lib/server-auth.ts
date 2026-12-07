export const sessionCookieName = "oralbank_session";

export function backendApiUrl(path: string) {
  const target = (process.env.API_PROXY_TARGET ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${target}${path.startsWith("/") ? path : `/${path}`}`;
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
