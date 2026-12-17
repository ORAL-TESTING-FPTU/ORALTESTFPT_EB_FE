"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Archive, FolderTree, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import Portal from "@/components/exam/Portal";
import { getSubjectCategories, invalidateSubjectCategoryCache } from "@/lib/subject-workspace";
import type { SubjectCategory } from "@/lib/subjects";

type Props = { onClose: () => void; onChanged: (categories: SubjectCategory[]) => void };
type FormState = { id?: number; code: string; name: string; description: string; displayOrder: string };
const EMPTY: FormState = { code: "", name: "", description: "", displayOrder: "0" };

function errorText(error: unknown) {
  if (error instanceof ApiError || error instanceof Error) return error.message;
  return "Không thể kết nối đến máy chủ.";
}

export default function SubjectCategoryManagerModal({ onClose, onChanged }: Props) {
  const [categories, setCategories] = useState<SubjectCategory[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await getSubjectCategories(true);
      setCategories(rows);
      onChanged(rows.filter((category) => category.isActive));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [onChanged]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  function edit(category: SubjectCategory) {
    setError("");
    setForm({ id: category.id, code: category.code, name: category.name, description: category.description ?? "", displayOrder: String(category.displayOrder) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = { code: form.code.trim().toUpperCase(), name: form.name.trim(), description: form.description.trim() || null, displayOrder: Number(form.displayOrder) };
      if (form.id) await apiFetch(`/api/v1/subject-categories/${form.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      else await apiFetch("/api/v1/subject-categories", { method: "POST", body: JSON.stringify(payload) });
      invalidateSubjectCategoryCache();
      setForm(EMPTY);
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  async function setActive(category: SubjectCategory, isActive: boolean) {
    if (!isActive && !window.confirm(`Lưu trữ nhóm “${category.name}”? Các môn học hiện có vẫn được giữ nguyên.`)) return;
    setError("");
    try {
      await apiFetch(`/api/v1/subject-categories/${category.id}`, { method: "PATCH", body: JSON.stringify({ isActive }) });
      invalidateSubjectCategoryCache();
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  async function remove(category: SubjectCategory) {
    if ((category._count?.subjects ?? 0) > 0) return;
    if (!window.confirm(`Xóa nhóm “${category.name}”?`)) return;
    setError("");
    try {
      await apiFetch(`/api/v1/subject-categories/${category.id}`, { method: "DELETE" });
      invalidateSubjectCategoryCache();
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  return (
    <Portal>
      <div className="modal-backdrop subject-category-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
        <section className="subject-category-manager" role="dialog" aria-modal="true" aria-labelledby="subject-category-title">
          <header className="subject-category-manager-head">
            <span className="subject-category-manager-icon"><FolderTree size={19} /></span>
            <div><span className="modal-kicker">QUẢN TRỊ HỆ THỐNG</span><h2 id="subject-category-title">Quản lý nhóm môn học</h2><p>Tạo nhóm như Tiếng Anh, Toán hoặc Lập trình để phân loại môn học.</p></div>
            <button type="button" className="icon-button" onClick={onClose} aria-label="Đóng"><X size={18} /></button>
          </header>
          <div className="subject-category-manager-body">
            <form className="subject-category-editor" onSubmit={(event) => void submit(event)}>
              <div className="subject-category-editor-title"><b>{form.id ? "Chỉnh sửa nhóm" : "Tạo nhóm mới"}</b>{form.id && <button type="button" className="text-button" onClick={() => { setForm(EMPTY); setError(""); }}>Hủy chỉnh sửa</button>}</div>
              <label>Mã nhóm<input required maxLength={40} value={form.code} placeholder="Ví dụ: ENGLISH" onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "_") })} /></label>
              <label>Tên nhóm<input required maxLength={120} value={form.name} placeholder="Ví dụ: Tiếng Anh" onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label>Mô tả<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Mô tả ngắn về nhóm môn học" /></label>
              <label>Thứ tự hiển thị<input type="number" min="0" step="1" value={form.displayOrder} onChange={(event) => setForm({ ...form, displayOrder: event.target.value })} /></label>
              {error && <div className="api-error" role="alert">{error}</div>}
              <button className="primary-button" disabled={saving}><Plus size={15} />{saving ? "Đang lưu…" : form.id ? "Lưu thay đổi" : "Tạo nhóm"}</button>
            </form>
            <div className="subject-category-list-panel">
              <div className="subject-category-list-title"><b>Danh sách nhóm</b><span>{categories.length}</span></div>
              {loading ? <div className="subject-category-state">Đang tải nhóm môn học…</div> : categories.length === 0 ? <div className="subject-category-state">Chưa có nhóm môn học. Tạo nhóm đầu tiên ở bên trái.</div> : (
                <div className="subject-category-list">
                  {categories.map((category) => <article className={`subject-category-row ${category.isActive ? "" : "archived"}`} key={category.id}>
                    <div className="subject-category-row-copy"><b>{category.name}</b><small>{category.code}{category.description ? ` · ${category.description}` : ""}</small></div>
                    <span className="subject-category-count">{category._count?.subjects ?? 0} môn</span>
                    <span className={`subject-category-status ${category.isActive ? "active" : "inactive"}`}>{category.isActive ? "Đang dùng" : "Đã lưu trữ"}</span>
                    <div className="subject-category-actions">
                      <button type="button" className="icon-button" onClick={() => edit(category)} title="Chỉnh sửa" aria-label={`Chỉnh sửa ${category.name}`}><Pencil size={15} /></button>
                      {category.isActive ? <button type="button" className="icon-button" onClick={() => void setActive(category, false)} title="Lưu trữ" aria-label={`Lưu trữ ${category.name}`}><Archive size={15} /></button> : <button type="button" className="icon-button" onClick={() => void setActive(category, true)} title="Kích hoạt lại" aria-label={`Kích hoạt ${category.name}`}><RotateCcw size={15} /></button>}
                      {!category._count?.subjects && <button type="button" className="icon-button danger-icon-button" onClick={() => void remove(category)} title="Xóa nhóm" aria-label={`Xóa ${category.name}`}><Trash2 size={15} /></button>}
                    </div>
                  </article>)}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </Portal>
  );
}
