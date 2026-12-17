"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, CircleHelp, LoaderCircle, Plus, Save, Tag, ToggleLeft, Trash2 } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";
import styles from "./SubjectCategorySettings.module.css";

type TagRow = { id: number; code: string; name: string; description: string | null; color: string; icon: string | null; displayOrder: number; status: "ACTIVE" | "DISABLED"; usageCount: number };
type TypeRow = { id: number; code: string; name: string; description: string | null; icon: string | null; status: string; runtimeSupported: boolean; implementationKey: string | null; version: number; enabled: boolean; usageCount: number };
type Settings = { category: { id: number; code: string; name: string; description: string | null; isActive: boolean }; subjects: Array<{ id: number; code: string; name: string }>; tags: TagRow[]; questionTypes: TypeRow[] };
type TagDraft = { code: string; name: string; description: string; color: string; icon: string; displayOrder: string };
const emptyTag: TagDraft = { code: "", name: "", description: "", color: "#DCEFE8", icon: "tag", displayOrder: "0" };
const errorMessage = (error: unknown) => error instanceof ApiError || error instanceof Error ? error.message : "Không thể tải cài đặt nhóm môn.";

function CategorySettingsContent() {
  const params = useParams<{ id: string }>();
  const categoryId = Number(params.id);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingTypes, setSavingTypes] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"types" | "tags">("types");
  const [draft, setDraft] = useState<TagDraft>(emptyTag);
  const [editingTagId, setEditingTagId] = useState<number | null>(null);
  const [tagFormOpen, setTagFormOpen] = useState(false);
  const [tagSaving, setTagSaving] = useState(false);

  const load = useCallback(async () => {
    if (!Number.isInteger(categoryId) || categoryId < 1) { setError("Mã nhóm môn không hợp lệ."); setLoading(false); return; }
    setLoading(true); setError("");
    try { setSettings(await apiFetch<Settings>(`/api/v1/subject-categories/${categoryId}/question-settings`)); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setLoading(false); }
  }, [categoryId]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const enabledIds = useMemo(() => new Set(settings?.questionTypes.filter((type) => type.enabled).map((type) => type.id) ?? []), [settings]);
  const runtimeCount = settings?.questionTypes.filter((type) => type.status === "ACTIVE" && type.runtimeSupported && type.implementationKey).length ?? 0;

  async function saveTypes(next: Set<number>) {
    if (!settings) return;
    setSavingTypes(true); setError(""); setNotice("");
    try {
      await apiFetch(`/api/v1/subject-categories/${categoryId}/question-types`, { method: "PUT", body: JSON.stringify({ questionTypeIds: [...next] }) });
      setSettings((current) => current ? { ...current, questionTypes: current.questionTypes.map((type) => ({ ...type, enabled: next.has(type.id) })) } : current);
      setNotice("Đã lưu danh sách loại câu hỏi dùng chung cho nhóm.");
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setSavingTypes(false); }
  }

  function beginTag(tag?: TagRow) {
    setEditingTagId(tag?.id ?? null);
    setTagFormOpen(true);
    setDraft(tag ? { code: tag.code, name: tag.name, description: tag.description ?? "", color: tag.color, icon: tag.icon ?? "", displayOrder: String(tag.displayOrder) } : emptyTag);
    setError(""); setNotice("");
  }

  async function saveTag(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!settings) return;
    setTagSaving(true); setError(""); setNotice("");
    const body = { code: draft.code.trim().toUpperCase().replace(/\s+/g, "_"), name: draft.name.trim(), description: draft.description.trim() || null, color: draft.color, icon: draft.icon.trim() || null, displayOrder: Number(draft.displayOrder) || 0 };
    try {
      if (editingTagId) await apiFetch(`/api/v1/question-tags/${editingTagId}`, { method: "PATCH", body: JSON.stringify(body) });
      else await apiFetch(`/api/v1/question-tags`, { method: "POST", body: JSON.stringify({ subjectCategoryId: categoryId, ...body, status: "ACTIVE" }) });
      setEditingTagId(null); setTagFormOpen(false); setDraft(emptyTag); setNotice(editingTagId ? "Đã cập nhật nhãn." : "Đã tạo nhãn dùng chung."); await load();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setTagSaving(false); }
  }

  async function toggleTag(tag: TagRow) {
    setError(""); setNotice("");
    try { await apiFetch(`/api/v1/question-tags/${tag.id}`, { method: "PATCH", body: JSON.stringify({ status: tag.status === "ACTIVE" ? "DISABLED" : "ACTIVE" }) }); setNotice(tag.status === "ACTIVE" ? "Đã tắt nhãn. Dữ liệu cũ vẫn được giữ." : "Đã bật nhãn."); await load(); }
    catch (cause) { setError(errorMessage(cause)); }
  }

  async function deleteTag(tag: TagRow) {
    if (tag.usageCount > 0 || !window.confirm(`Xóa nhãn “${tag.name}”?`)) return;
    setError("");
    try { await apiFetch(`/api/v1/question-tags/${tag.id}`, { method: "DELETE" }); setNotice("Đã xóa nhãn."); await load(); }
    catch (cause) { setError(errorMessage(cause)); }
  }

  return <div className={styles.page}>
    <div className={styles.breadcrumb}><Link href="/subject-management"><ArrowLeft size={14}/> Quản lý môn học</Link><span>/</span><span>{settings?.category.name ?? "Cài đặt nhóm môn"}</span></div>
    <header className={styles.header}>
      <div><div className={styles.eyebrow}>CẤU HÌNH DÙNG CHUNG · {settings?.category.code ?? "NHÓM MÔN"}</div><h1>{settings?.category.name ?? "Cài đặt nhóm môn"}</h1><p>Quản lý nhãn và loại câu hỏi được phép dùng cho các môn trong nhóm này.</p></div>
      {settings && <div className={styles.subjects}><b>{settings.subjects.length} môn dùng chung</b><span>{settings.subjects.map((subject) => subject.code).join(" · ") || "Chưa có môn được gán"}</span></div>}
    </header>
    <section className={styles.workspace}>
      <nav className={styles.tabs} aria-label="Cài đặt nhóm môn">
        <button className={tab === "types" ? styles.selected : ""} onClick={() => { setTab("types"); setEditingTagId(null); }} type="button"><ToggleLeft size={16}/> Loại câu hỏi <span>{enabledIds.size}</span></button>
        <button className={tab === "tags" ? styles.selected : ""} onClick={() => setTab("tags")} type="button"><Tag size={16}/> Nhãn <span>{settings?.tags.length ?? 0}</span></button>
      </nav>
      {error && <div className={styles.error} role="alert">{error}<button type="button" onClick={() => void load()}>Tải lại</button></div>}
      {notice && <div className={styles.notice} role="status">{notice}</div>}
      {loading ? <div className={styles.loading}><LoaderCircle className="spin" size={18}/> Đang tải cấu hình nhóm môn…</div> : !settings ? <div className={styles.empty}><CircleHelp size={24}/><b>Không tải được nhóm môn</b><span>Kiểm tra kết nối máy chủ rồi thử tải lại.</span><button className="secondary-button" onClick={() => void load()} type="button">Thử lại</button></div> : tab === "types" ? <>
        <div className={styles.sectionHead}><div><h2>Loại câu hỏi được phép</h2><p>Bật loại câu hỏi mà mọi môn thuộc nhóm này có thể dùng khi tạo cấu hình. Loại chưa có runtime không thể bật.</p></div><button className="primary-button" type="button" disabled={savingTypes} onClick={() => void saveTypes(enabledIds)}><Save size={14}/>{savingTypes ? "Đang lưu…" : "Lưu thay đổi"}</button></div>
        <div className={styles.summary}><span><b>{enabledIds.size}</b> đang bật</span><span><b>{runtimeCount}</b> loại có thể chạy</span><span>{settings.subjects.length} môn dùng chung danh sách này</span></div>
        <div className={styles.typeList}>{settings.questionTypes.map((type) => {
          const canEnable = type.status === "ACTIVE" && type.runtimeSupported && Boolean(type.implementationKey);
          return <label className={`${styles.typeRow} ${!canEnable ? styles.unsupported : ""}`} key={type.id}>
            <input type="checkbox" checked={enabledIds.has(type.id)} disabled={(!canEnable && !type.enabled) || savingTypes} onChange={(event) => { const next = new Set(enabledIds); if (event.target.checked) next.add(type.id); else next.delete(type.id); setSettings((current) => current ? { ...current, questionTypes: current.questionTypes.map((item) => ({ ...item, enabled: next.has(item.id) })) } : current); }} />
            <span className={styles.typeCopy}><b>{type.name}</b><code>{type.code}</code><small>{type.description || type.implementationKey || "Chưa có mô tả"}</small></span>
            <span className={`${styles.typeStatus} ${canEnable ? styles.ready : styles.notReady}`}>{canEnable ? "Có thể sử dụng" : "Runtime chưa hỗ trợ"}</span>
            <span className={styles.usage}>{type.usageCount} cấu hình/câu hỏi</span>
          </label>;
        })}</div>
        {!settings.questionTypes.length && <div className={styles.empty}>Chưa có loại câu hỏi Moodle trong hệ thống.</div>}
        <div className={styles.bottomSave}><span>Thay đổi chỉ áp dụng cho cấu hình và câu hỏi mới; dữ liệu cũ được giữ nguyên.</span><button className="primary-button" type="button" disabled={savingTypes} onClick={() => void saveTypes(enabledIds)}><Check size={14}/>{savingTypes ? "Đang lưu…" : "Lưu danh sách"}</button></div>
      </> : <>
        <div className={styles.sectionHead}><div><h2>Nhãn dùng chung</h2><p>Các môn trong nhóm cùng chọn từ danh sách nhãn này; cấu hình câu hỏi vẫn được tạo riêng theo từng môn.</p></div><button className="primary-button" type="button" onClick={() => beginTag()}><Plus size={14}/> Tạo nhãn</button></div>
        {tagFormOpen ? <form className={styles.tagForm} onSubmit={saveTag}>
          <div className={styles.formTitle}><b>{editingTagId ? "Chỉnh sửa nhãn" : "Nhãn mới"}</b><button type="button" className="secondary-button" onClick={() => { setEditingTagId(null); setTagFormOpen(false); setDraft(emptyTag); }}>Hủy</button></div>
          <label>Mã nhãn<input required maxLength={64} value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value.replace(/[^a-zA-Z0-9_ ]/g, "") })} placeholder="VD: LISTENING"/></label>
          <label>Tên nhãn<input required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="VD: Nghe hiểu"/></label>
          <label className={styles.formWide}>Mô tả<textarea maxLength={1000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Mục đích phân loại nhãn"/></label>
          <label>Màu nhãn<span className={styles.colorInput}><input type="color" value={draft.color} onChange={(event) => setDraft({ ...draft, color: event.target.value })}/>{draft.color}</span></label>
          <label>Biểu tượng<input value={draft.icon} onChange={(event) => setDraft({ ...draft, icon: event.target.value })} placeholder="tag"/></label>
          <label>Thứ tự<input type="number" min="0" value={draft.displayOrder} onChange={(event) => setDraft({ ...draft, displayOrder: event.target.value })}/></label>
          <div className={styles.formActions}><button className="primary-button" disabled={tagSaving} type="submit"><Save size={14}/>{tagSaving ? "Đang lưu…" : "Lưu nhãn"}</button></div>
        </form> : null}
        <div className={styles.tagList}>{settings.tags.map((tag) => <div className={styles.tagRow} key={tag.id}>
          <span className={styles.tagSwatch} style={{ backgroundColor: tag.color }}/><span className={styles.tagName}><b>{tag.name}</b><code>{tag.code}</code><small>{tag.description || "Chưa có mô tả"}</small></span>
          <span className={styles.usage}>{tag.usageCount} cấu hình/câu hỏi</span><span className={`${styles.typeStatus} ${tag.status === "ACTIVE" ? styles.ready : styles.notReady}`}>{tag.status === "ACTIVE" ? "Đang bật" : "Đã tắt"}</span>
          <div className={styles.rowActions}><button type="button" className="secondary-button" onClick={() => beginTag(tag)}>Sửa</button><button type="button" className="secondary-button" onClick={() => void toggleTag(tag)}>{tag.status === "ACTIVE" ? "Tắt" : "Bật"}</button><button aria-label={`Xóa ${tag.name}`} title={tag.usageCount ? "Nhãn đang được tham chiếu" : "Xóa nhãn"} type="button" className="secondary-button" disabled={tag.usageCount > 0} onClick={() => void deleteTag(tag)}><Trash2 size={14}/></button></div>
        </div>)}{!settings.tags.length && <div className={styles.empty}><Tag size={23}/><b>Nhóm chưa có nhãn</b><span>Tạo nhãn đầu tiên để chia sẻ cho các môn trong nhóm.</span></div>}</div>
      </>}
    </section>
  </div>;
}

export default function SubjectCategorySettingsPage() {
  return <WorkspacePageFrame active="subjects" title="Cài đặt nhóm môn" scope="system" requireAdmin>{() => <CategorySettingsContent/>}</WorkspacePageFrame>;
}
