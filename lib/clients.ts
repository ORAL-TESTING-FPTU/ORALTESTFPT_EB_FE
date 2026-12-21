import { apiRequest } from "@/lib/api-code";

export const ALL_SCOPES = [
  { value: "course:read", label: "course:read", help: "Xem danh sách môn học được cấp." },
  { value: "exam:read", label: "exam:read", help: "Xem danh sách đề đã duyệt trong môn học được cấp." },
  { value: "exam:export:json", label: "exam:export:json", help: "Tải nội dung đầy đủ của đề đã duyệt dưới dạng JSON." },
] as const;
export const INTERNAL_SCOPE = "api:internal" as const;

export type TokenStatus = "ACTIVE" | "REVOKED" | "EXPIRED";
export type ClientToken = { id: number; clientId: number; prefix: string; status: TokenStatus; createdById: number | null; createdAt: string; expiresAt: string | null; revokedAt: string | null; lastUsedAt: string | null; rotatedFromId: number | null };
export type ApiClient = { id: number; code: string; name: string; matchingKey: string; contactEmail: string | null; isActive: boolean; scopes: string[]; subjectIds: number[]; createdById: number | null; createdAt: string; updatedAt: string; tokenCount?: { total: number; active: number }; tokens?: ClientToken[] };
export type ClientList = { data: ApiClient[]; pagination: { page: number; limit: number; total: number; totalPages: number } };
export type IssuedToken = ClientToken & { token: string };
export type ClientInput = { code?: string; name: string; contactEmail: string | null; matchingKey?: string; scopes: string[]; subjectIds: number[]; isActive?: boolean };

export const clientErrors: Record<string, string> = {
  CONFLICT: "Mã client hoặc matching key đã tồn tại.",
  TOKEN_NOT_ACTIVE: "Token này đã bị thu hồi nên không xoay vòng được.",
  VALIDATION_ERROR: "Dữ liệu chưa hợp lệ.",
  FORBIDDEN_ROLE: "Chỉ quản trị viên được quản lý client.",
};

export const codePattern = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
export const listClients = (params: URLSearchParams) => apiRequest<ClientList>(`/api/v1/clients?${params}`);
export const getClient = (id: number) => apiRequest<ApiClient>(`/api/v1/clients/${id}`);
export const createClient = (input: ClientInput) => apiRequest<ApiClient>("/api/v1/clients", { method: "POST", body: JSON.stringify(input) });
export const updateClient = (id: number, input: Partial<ClientInput>) => apiRequest<ApiClient>(`/api/v1/clients/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const createToken = (id: number, expiresAt?: string) => apiRequest<IssuedToken>(`/api/v1/clients/${id}/tokens`, { method: "POST", body: JSON.stringify(expiresAt ? { expiresAt } : {}) });
export const revokeToken = (id: number, tokenId: number) => apiRequest<ClientToken>(`/api/v1/clients/${id}/tokens/${tokenId}/revoke`, { method: "POST" });
export const rotateToken = (id: number, tokenId: number, expiresAt?: string) => apiRequest<IssuedToken>(`/api/v1/clients/${id}/tokens/${tokenId}/rotate`, { method: "POST", body: JSON.stringify(expiresAt ? { expiresAt } : {}) });
