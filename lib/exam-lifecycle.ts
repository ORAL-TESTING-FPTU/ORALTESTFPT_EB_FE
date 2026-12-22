import { apiRequest } from "@/lib/api-code";

export type ExamStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "INACTIVE";
export type LifecycleAction = "submit" | "approve" | "reject" | "deactivate" | "reopen";
export type Role = "ADMIN" | "MANAGER" | "LECTURER";

export const statusLabel: Record<ExamStatus, string> = { DRAFT: "Nháp", SUBMITTED: "Đã gửi duyệt", APPROVED: "Đã duyệt", REJECTED: "Bị từ chối", INACTIVE: "Ngừng sử dụng" };

export const actionMeta: Record<LifecycleAction, { label: string; from: ExamStatus[]; roles: Role[] }> = {
  submit: { label: "Gửi duyệt", from: ["DRAFT"], roles: ["ADMIN", "MANAGER", "LECTURER"] },
  approve: { label: "Duyệt", from: ["SUBMITTED"], roles: ["ADMIN", "MANAGER"] },
  reject: { label: "Từ chối", from: ["SUBMITTED"], roles: ["ADMIN", "MANAGER"] },
  deactivate: { label: "Ngừng sử dụng", from: ["APPROVED"], roles: ["ADMIN"] },
  reopen: { label: "Mở lại thành nháp", from: ["REJECTED", "INACTIVE"], roles: ["ADMIN", "MANAGER"] },
};

export const allowedActions = (status: ExamStatus, role: Role) => (Object.keys(actionMeta) as LifecycleAction[]).filter((action) => actionMeta[action].from.includes(status) && actionMeta[action].roles.includes(role));

/** SUBMITTED and INACTIVE exams cannot be edited (backend answers 409 EXAM_LOCKED). */
export const isExamLocked = (status: ExamStatus) => status === "SUBMITTED" || status === "INACTIVE";
export const lockedMessage = (status: ExamStatus) => status === "SUBMITTED" ? "Bộ đề đang chờ duyệt nên không thể chỉnh sửa. Hãy chờ quản trị viên duyệt hoặc từ chối." : "Bộ đề đã ngừng sử dụng. Mở lại thành bản nháp để chỉnh sửa.";

export const lifecycleErrors: Record<string, string> = {
  FORBIDDEN_ROLE: "Vai trò hiện tại không được phép thực hiện thao tác này.",
  INVALID_TRANSITION: "Trạng thái bộ đề đã thay đổi, hãy tải lại trang.",
  SELF_REVIEW: "Cần một quản trị viên khác duyệt đề này (người gửi duyệt không được tự duyệt).",
  EXAM_LOCKED: "Bộ đề đang bị khóa chỉnh sửa vì chờ duyệt hoặc đã ngừng sử dụng.",
  VALIDATION_ERROR: "Dữ liệu chưa hợp lệ.",
  NOT_FOUND: "Không tìm thấy bộ đề.",
};

export type VersionInfo = { revisionNo: number; status: ExamStatus; isApproved: boolean; checksum: string; submittedBy: Person | null; submittedAt: string | null; reviewedBy: Person | null; reviewedAt: string | null; rejectReason: string | null; createdAt: string };
export type Person = { id: number; email: string; fullName: string };
export type TransitionResult = { id: number; status: ExamStatus; approvedRevisionNo: number | null; version: VersionInfo | null };
export type HistoryEntry = { id: number; revisionNo: number | null; fromStatus: ExamStatus; toStatus: ExamStatus; action: string; actor: Person | null; reason: string | null; createdAt: string };

export type ExamQuestionChange = {
  itemId: number; itemNo: number; partNo: number; sectionCode: string;
  sourceQuestionBankId: number | null; saveAsNewQuestion: boolean;
  changes: Record<string, { before: unknown; after: unknown }>;
};
export const runLifecycleAction = (id: number, action: LifecycleAction, reason?: string, revisionNo?: number) =>
  apiRequest<TransitionResult>(`/api/v1/exam-forms/${id}/${action}`, {
    method: "POST",
    body: action === "approve" && revisionNo !== undefined ? JSON.stringify({ revisionNo })
      : action === "reject" || reason ? JSON.stringify({ reason }) : undefined,
  });
export const fetchStatusHistory = (id: number) => apiRequest<{ data: HistoryEntry[] }>(`/api/v1/exam-forms/${id}/status-history`).then((r) => r.data);
export const fetchVersions = (id: number) => apiRequest<{ data: VersionInfo[] }>(`/api/v1/exam-forms/${id}/versions`).then((r) => r.data);
export const fetchVersion = (id: number, revisionNo: number) =>
  apiRequest<VersionInfo & { questionChanges?: ExamQuestionChange[] }>(`/api/v1/exam-forms/${id}/versions/${revisionNo}`);
