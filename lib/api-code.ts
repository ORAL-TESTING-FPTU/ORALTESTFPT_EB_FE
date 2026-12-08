/** Like apiFetch, but keeps the backend error `code` (and the whole body) so screens can react to it. */
export class CodedApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string, public readonly body?: unknown) {
    super(message);
    this.name = "CodedApiError";
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const hasBody = init?.body !== undefined && init.body !== null;
  const response = await fetch(path, { ...init, headers: { ...(hasBody ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string; code?: string } | null;
    if (response.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event("oralbank:unauthorized"));
    throw new CodedApiError(body?.error ?? response.statusText ?? "Không thể kết nối API", response.status, body?.code, body);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function errorText(cause: unknown, codeMessages: Record<string, string> = {}) {
  if (cause instanceof CodedApiError) return (cause.code && codeMessages[cause.code]) || cause.message;
  return cause instanceof Error ? cause.message : "Không kết nối được với API.";
}

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("vi-VN", { hour12: false });
}

export function relativeTime(value: string | null | undefined) {
  if (!value) return "Chưa dùng";
  const diff = Date.now() - new Date(value).getTime();
  if (Number.isNaN(diff)) return "—";
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.round(hours / 24)} ngày trước`;
}
