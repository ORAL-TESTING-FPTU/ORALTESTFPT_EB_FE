export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

/** Requests stay same-origin; proxy.ts forwards them to Fastify with the session cookie. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const apiPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(apiPath, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string; details?: string } | null;
    if (response.status === 401 && apiPath.startsWith("/api/v1/") && typeof window !== "undefined") {
      window.dispatchEvent(new Event("oralbank:unauthorized"));
    }
    const message = payload?.error ?? response.statusText ?? "Không thể kết nối API";
    const details = typeof payload?.details === "string" ? payload.details.trim() : "";
    throw new ApiError(details ? `${message}: ${details}` : message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
