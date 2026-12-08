export type ExportFormat = "json" | "pdf";
export type ExportSource = "working" | "approved";

export const exportErrors: Record<string, string> = {
  NO_APPROVED_VERSION: "Chưa có bản đã duyệt để xuất.",
  FORBIDDEN_ROLE: "Chỉ quản trị viên được xuất kèm đáp án.",
  PDF_RENDER_FAILED: "Không tạo được PDF. Hãy thử lại hoặc xuất JSON.",
  NOT_FOUND: "Không tìm thấy bộ đề.",
  VALIDATION_ERROR: "Tham số xuất không hợp lệ.",
};

export type ExportResult = { filename: string; revisionNo: number | null; checksum: string | null; size: number };

function filenameFrom(header: string | null, fallback: string) {
  const match = header?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  if (!match?.[1]) return fallback;
  try { return decodeURIComponent(match[1]); } catch { return match[1]; }
}

/** Downloads an exam package as a file. Throws Error(message) with a Vietnamese message on failure. */
export async function downloadExam(id: number, options: { format: ExportFormat; source: ExportSource; includeAnswers: boolean; fallbackName: string }): Promise<ExportResult> {
  const params = new URLSearchParams({ format: options.format, source: options.source, includeAnswers: String(options.includeAnswers), download: "true" });
  const response = await fetch(`/api/v1/exam-forms/${id}/export?${params.toString()}`);
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event("oralbank:unauthorized"));
    const body = await response.json().catch(() => null) as { error?: string; code?: string } | null;
    throw new Error((body?.code && exportErrors[body.code]) || body?.error || "Không xuất được bộ đề.");
  }
  const blob = await response.blob();
  const filename = filenameFrom(response.headers.get("content-disposition"), `${options.fallbackName}.${options.format}`);
  let revisionNo: number | null = null;
  let checksum: string | null = null;
  if (options.format === "json") {
    try {
      const manifest = (JSON.parse(await blob.text()) as { manifest?: { revisionNo?: number | null; checksum?: string } }).manifest;
      revisionNo = manifest?.revisionNo ?? null; checksum = manifest?.checksum ?? null;
    } catch { /* the file is still saved even if the manifest cannot be read */ }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { filename, revisionNo, checksum, size: blob.size };
}
