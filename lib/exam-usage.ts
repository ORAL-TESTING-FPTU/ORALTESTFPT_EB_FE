import { apiRequest } from "@/lib/api-code";

export type UsageRow = { id: number; clientId: number | null; clientCode: string; examFormId: number | null; formSourceId: string | null; courseCode: string; formNo: string; revisionNo: number | null; checksum: string | null; format: "JSON_EXPORT" | "PDF_EXPORT"; matchingKey: string | null; outcome: "SUCCESS" | "FAILURE"; errorCode: string | null; httpStatus: number; requestId: string; includesAnswers: boolean; tokenPrefix: string | null; createdAt: string };
export type UsageList = { data: UsageRow[]; pagination: { page: number; limit: number; total: number; totalPages: number } };
export type ClientApiRequestLog = { id: string; clientId: number | null; clientCode: string | null; method: string; route: string; statusCode: number; durationMs: number; requestId: string; createdAt: string };
export type ClientApiLogList = { data: ClientApiRequestLog[]; pagination: { page: number; limit: number; total: number; totalPages: number }; retentionDays: number };
export type UsageFilters = { clientCode: string; courseCode: string; formNo: string; format: string; outcome: string; from: string; to: string };

export const emptyFilters: UsageFilters = { clientCode: "", courseCode: "", formNo: "", format: "", outcome: "", from: "", to: "" };
export const MAX_RANGE_DAYS = 366;

export const errorExplanation: Record<string, string> = {
  EXAM_NOT_AVAILABLE: "Bộ đề không tồn tại hoặc chưa có bản đã duyệt.",
  INSUFFICIENT_SCOPE: "Token không có quyền cho định dạng yêu cầu.",
  VALIDATION_ERROR: "Client gửi tham số không hợp lệ.",
  INTERNAL_ERROR: "Lỗi nội bộ của máy chủ.",
};

/** Date inputs give yyyy-mm-dd; the API wants ISO 8601 with an offset. */
export function rangeError(filters: UsageFilters) {
  if (filters.from && filters.to) {
    const from = new Date(`${filters.from}T00:00:00`).getTime(), to = new Date(`${filters.to}T23:59:59`).getTime();
    if (from > to) return "Ngày bắt đầu phải trước ngày kết thúc.";
    if ((to - from) / 86_400_000 > MAX_RANGE_DAYS) return `Khoảng thời gian tối đa ${MAX_RANGE_DAYS} ngày.`;
  }
  return "";
}

export function listUsage(filters: UsageFilters, page: number) {
  const params = new URLSearchParams({ page: String(page), limit: "20" });
  for (const key of ["clientCode", "courseCode", "formNo", "format", "outcome"] as const) if (filters[key].trim()) params.set(key, filters[key].trim());
  if (filters.from) params.set("from", new Date(`${filters.from}T00:00:00`).toISOString());
  if (filters.to) params.set("to", new Date(`${filters.to}T23:59:59`).toISOString());
  return apiRequest<UsageList>(`/api/v1/exam-usages?${params}`);
}

export function listClientApiLogs(filters: { clientCode: string; method: string; route: string; requestId: string; statusCode: string; minDurationMs: string; maxDurationMs: string }, page: number) {
  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (filters.clientCode.trim()) params.set("clientCode", filters.clientCode.trim());
  if (filters.method.trim()) params.set("method", filters.method.trim().toUpperCase());
  if (filters.route.trim()) params.set("route", filters.route.trim());
  if (filters.requestId.trim()) params.set("requestId", filters.requestId.trim());
  if (filters.statusCode.trim()) params.set("statusCode", filters.statusCode.trim());
  if (filters.minDurationMs.trim()) params.set("minDurationMs", filters.minDurationMs.trim());
  if (filters.maxDurationMs.trim()) params.set("maxDurationMs", filters.maxDurationMs.trim());
  return apiRequest<ClientApiLogList>(`/api/v1/client-api-logs?${params}`);
}
