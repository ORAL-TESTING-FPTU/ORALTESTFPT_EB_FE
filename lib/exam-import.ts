export type ImportIssue = { path?: string; code: string; message: string };
export type ImportSummary = { courseCode: string; formNo: string; parts: number; sections: number; stimuli: number; items: number; answerKeys: number; scoringRules: number };
export type ImportDuplicate = { formNo: string; courseCode: string; match: "import" | "approved" };
export type PreviewResult = { valid: boolean; issues: ImportIssue[]; warnings: ImportIssue[]; summary: ImportSummary; checksum: string | null; duplicates: ImportDuplicate[] };
export type ImportResult = { id: number; courseCode: string; formNo: string; status: "DRAFT"; checksum: string; summary: ImportSummary; warnings: ImportIssue[] };

export const MAX_IMPORT_BYTES = 1_048_576;

async function post(path: string, text: string, query: Record<string, string>) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
  const response = await fetch(`/api/v1/exam-forms/import${path}${params.size ? `?${params}` : ""}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: text });
  if (response.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event("oralbank:unauthorized"));
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

function failure(status: number, body: { error?: string; code?: string } | null): never {
  if (status === 413) throw new Error("File vượt quá 1 MB.");
  if (status === 400 && body?.code === "INVALID_JSON") throw new Error("File không phải JSON hợp lệ.");
  throw new Error(body?.error ?? "Không kết nối được với API.");
}

export async function previewImport(text: string, options: { formNo?: string; sourceName?: string }) {
  const { status, body } = await post("/preview", text, { formNo: options.formNo ?? "", sourceName: options.sourceName ?? "" });
  if (status !== 200) failure(status, body);
  return body as PreviewResult;
}

/** Resolves to the result, or to the list of issues when the server answers 422. */
export async function runImport(text: string, options: { formNo?: string; sourceName?: string }): Promise<{ ok: true; result: ImportResult } | { ok: false; issues: ImportIssue[] }> {
  const { status, body } = await post("", text, { formNo: options.formNo ?? "", sourceName: options.sourceName ?? "" });
  if (status === 201) return { ok: true, result: body as ImportResult };
  if (status === 422 && Array.isArray(body?.issues)) return { ok: false, issues: body.issues as ImportIssue[] };
  failure(status, body);
}

export const warningText: Record<string, string> = {
  CHECKSUM_MISMATCH: "Checksum trong file không khớp nội dung: file có thể đã bị chỉnh sửa sau khi xuất.",
  SENSITIVE_IGNORED: "File có đáp án nhưng chỉ quản trị viên mới nhập được đáp án, nên phần đáp án bị bỏ qua.",
  SCORING_RULE_REUSED: "Thang điểm trùng tên với thang điểm đã có nhưng nội dung khác: hệ thống dùng lại thang điểm đã có.",
  DUPLICATE_CONTENT: "Nội dung trùng với một bộ đề khác. Vẫn có thể nhập, hệ thống sẽ tạo bản nháp mới.",
  ISSUES_TRUNCATED: "Có quá nhiều lỗi nên chỉ hiển thị một phần.",
};

export const issueText: Record<string, string> = {
  UNSUPPORTED_SCHEMA_VERSION: "Phiên bản định dạng file không được hỗ trợ.",
  INVALID_VALUE: "Giá trị không hợp lệ.",
  INVALID_BODY: "Nội dung file phải là một đối tượng JSON.",
  UNKNOWN_SUBJECT: "Môn học không tồn tại trong hệ thống.",
  UNKNOWN_UNIT: "Unit không tồn tại trong môn học này.",
  DUPLICATE_SOURCE_ID: "Mã định danh (sourceId) bị trùng.",
  DUPLICATE_KEY: "Số thứ tự hoặc mã bị trùng trong cùng một nhóm.",
  DANGLING_REFERENCE: "Tham chiếu tới phần tử không có trong file.",
  DEPENDENCY_CYCLE: "Các section phụ thuộc vòng tròn lẫn nhau.",
  OUT_OF_RANGE: "Giá trị nằm ngoài khoảng cho phép.",
  CONFLICTING_SCORING_RULE: "Thang điểm bị khai báo mâu thuẫn.",
  DUPLICATE_FORM_NO: "Mã bộ đề đã tồn tại. Hãy đổi mã bộ đề bên dưới.",
  LIMIT_EXCEEDED: "Vượt giới hạn số lượng cho phép.",
};

/** Groups an issue path such as form.parts.0.sections.1.items.3.type into a readable section label. */
export function issueGroup(path: string | undefined) {
  if (!path) return "Chung";
  if (path.startsWith("query.")) return "Tham số nhập";
  if (path.startsWith("sensitive")) return "Đáp án và thang điểm";
  const items = path.match(/^form\.parts\.(\d+)\.sections\.(\d+)\.items\.(\d+)/);
  if (items) return `Phần ${Number(items[1]) + 1} › Section ${Number(items[2]) + 1} › Câu hỏi ${Number(items[3]) + 1}`;
  const stimuli = path.match(/^form\.parts\.(\d+)\.sections\.(\d+)\.stimuli\.(\d+)/);
  if (stimuli) return `Phần ${Number(stimuli[1]) + 1} › Section ${Number(stimuli[2]) + 1} › Ngữ liệu ${Number(stimuli[3]) + 1}`;
  const section = path.match(/^form\.parts\.(\d+)\.sections\.(\d+)/);
  if (section) return `Phần ${Number(section[1]) + 1} › Section ${Number(section[2]) + 1}`;
  const part = path.match(/^form\.parts\.(\d+)/);
  if (part) return `Phần thi ${Number(part[1]) + 1}`;
  if (path.startsWith("form")) return "Thông tin bộ đề";
  return "Chung";
}
