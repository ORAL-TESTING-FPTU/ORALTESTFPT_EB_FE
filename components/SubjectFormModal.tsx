"use client";

import { useState, type FormEvent } from "react";
import { BookOpen, X } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import DropdownSelect from "@/components/DropdownSelect";
import Portal from "@/components/exam/Portal";
import { invalidateSubjectCategoryCache } from "@/lib/subject-workspace";
import type { Subject, SubjectCategory } from "@/lib/subjects";

type Props = {
  /** Subject to edit; omit to create a new one. */
  subject?: Subject | null;
  categories?: SubjectCategory[];
  defaultCategoryId?: number | null;
  onClose: () => void;
  onSaved: (subject: Subject) => void;
  /** When given, shows a "Xóa môn học" action in the footer. */
  onDelete?: () => void;
};

function messageFor(error: unknown) {
  if (error instanceof ApiError || error instanceof Error) return error.message;
  return "Không kết nối được với API.";
}

export default function SubjectFormModal({ subject, categories = [], defaultCategoryId, onClose, onSaved, onDelete }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [categoryId, setCategoryId] = useState(subject?.categoryId == null ? (defaultCategoryId ? String(defaultCategoryId) : "") : String(subject.categoryId));
  const isNew = !subject;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const body = {
      code: String(values.get("code")).trim().toUpperCase(),
      name: String(values.get("name")).trim(),
      description: String(values.get("description")).trim() || null,
      isActive: values.get("isActive") === "on",
      categoryId: categoryId ? Number(categoryId) : null,
    };

    setSaving(true);
    setError("");
    try {
      const saved = isNew
        ? await apiFetch<Subject>("/api/v1/subjects", { method: "POST", body: JSON.stringify(body) })
        : await apiFetch<Subject>(`/api/v1/subjects/${subject.id}`, { method: "PATCH", body: JSON.stringify(body) });
      invalidateSubjectCategoryCache();
      onSaved(saved);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Portal><div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section className="question-modal management-modal subject-form-modal" role="dialog" aria-modal="true" aria-labelledby="subject-form-title" aria-describedby="subject-form-description">
        <div className="modal-header subject-form-header">
          <span className="subject-form-icon" aria-hidden="true"><BookOpen size={19} /></span>
          <div className="subject-form-heading">
            <span className="modal-kicker">CẤU HÌNH MÔN HỌC</span>
            <h2 id="subject-form-title">{isNew ? "Thêm môn học" : "Chỉnh sửa môn học"}</h2>
            <p id="subject-form-description">Khai báo thông tin để tổ chức kho câu hỏi và bộ đề theo môn.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Đóng">
            <X size={17} />
          </button>
        </div>
        <form onSubmit={(event) => void submit(event)}>
          {error && <div className="api-error" role="alert">{error}</div>}
          <div className="form-grid">
            <label>
              Mã môn
              <input
                name="code"
                required
                maxLength={20}
                autoCapitalize="characters"
                defaultValue={subject?.code ?? ""}
                placeholder="Ví dụ: ENG101"
                onChange={(event) => {
                  const caret = event.currentTarget.selectionStart;
                  event.currentTarget.value = event.currentTarget.value.toUpperCase();
                  event.currentTarget.setSelectionRange(caret, caret);
                }}
              />
            </label>
            <label>
              Tên môn
              <input name="name" required maxLength={150} defaultValue={subject?.name ?? ""} placeholder="Tên môn học" />
            </label>
            <label className="form-full">
              Mô tả
              <textarea name="description" defaultValue={subject?.description ?? ""} placeholder="Mô tả ngắn" />
            </label>
            <label className="form-full">
              Nhóm môn học
              <DropdownSelect
                ariaLabel="Nhóm môn học"
                value={categoryId}
                onChange={setCategoryId}
                options={[
                  { value: "", label: "Chưa phân nhóm" },
                  ...categories.filter((category) => category.isActive || String(category.id) === categoryId).map((category) => ({ value: String(category.id), label: category.name })),
                  ...(categoryId && !categories.some((category) => String(category.id) === categoryId) && subject?.category
                    ? [{ value: categoryId, label: `${subject.category.name} (đã lưu trữ)` }]
                    : []),
                ]}
              />
            </label>
            <label className="management-checkbox form-full">
              <input name="isActive" type="checkbox" defaultChecked={subject?.isActive ?? true} /> Đang hoạt động
            </label>
          </div>
          <div className="modal-footer">
            {onDelete && (
              <button type="button" className="danger-text-button" onClick={onDelete} disabled={saving}>
                Xóa môn học
              </button>
            )}
            <button type="button" className="secondary-button" onClick={onClose}>Hủy</button>
            <button className="primary-button" disabled={saving}>{saving ? "Đang lưu..." : "Lưu môn học"}</button>
          </div>
        </form>
      </section>
    </div></Portal>
  );
}
