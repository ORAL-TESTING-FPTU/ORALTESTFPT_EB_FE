"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Archive, Check, CircleHelp, LoaderCircle, Pencil, Plus, Search, Tags, Trash2, X } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { apiFetch } from "@/lib/api";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import styles from "../question-management/QuestionManagement.module.css";

type TagStatus = "ACTIVE" | "DISABLED";
type QuestionTag = {
  id: number; subjectId: number | null; subjectCategoryId?: number | null; code: string; name: string; description: string | null;
  color: string | null; icon: string | null; displayOrder: number; status: TagStatus;
  usageCount?: number; configurationCount?: number; _count?: { configurations?: number; questionConfigurations?: number; questions?: number };
};
type TagList = QuestionTag[] | { data: QuestionTag[]; total?: number };
type Draft = { id: number | null; code: string; name: string; description: string; color: string; icon: string; displayOrder: string };
const blank: Draft = { id: null, code: "", name: "", description: "", color: "#2d8974", icon: "tag", displayOrder: "0" };

function getRows(payload: TagList): QuestionTag[] { return Array.isArray(payload) ? payload : payload.data; }
function usage(tag: QuestionTag) { return tag.usageCount ?? tag.configurationCount ?? tag._count?.configurations ?? tag._count?.questionConfigurations ?? 0; }

export default function QuestionTagsPage() {
  return <WorkspacePageFrame active="question-tags" title="Nhãn câu hỏi" requireAdmin>{() => <TagWorkspace />}</WorkspacePageFrame>;
}

function TagWorkspace() {
  const { current: subject, loading: subjectLoading } = useSubjectWorkspace();
  const [rows, setRows] = useState<QuestionTag[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"" | TagStatus>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);

  useEffect(() => {
    if (!drawer) return;
    document.body.classList.add("question-tag-drawer-open");
    return () => document.body.classList.remove("question-tag-drawer-open");
  }, [drawer]);

  const load = useCallback(async () => {
    if (!subject) { setRows([]); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const result = await apiFetch<TagList>(`/api/v1/question-tags?subjectId=${subject.id}&includeInactive=true`);
      setRows(getRows(result));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được nhãn môn học."); }
    finally { setLoading(false); }
  }, [subject]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  const visible = useMemo(() => rows.filter((row) => {
    const matches = !query.trim() || `${row.name} ${row.code} ${row.description ?? ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    return matches && (!status || row.status === status);
  }), [rows, query, status]);
  const openNew = () => { setDraft({ ...blank, displayOrder: String(rows.length * 10) }); setDrawer(true); };
  const openEdit = (tag: QuestionTag) => { setDraft({ id: tag.id, code: tag.code, name: tag.name, description: tag.description ?? "", color: tag.color || "#2d8974", icon: tag.icon || "tag", displayOrder: String(tag.displayOrder) }); setDrawer(true); };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!subject) return;
    setSaving(true); setError("");
    const payload = { subjectId: subject.id, code: draft.code.trim().toUpperCase().replace(/\s+/g, "_"), name: draft.name.trim(), description: draft.description.trim() || null, color: draft.color, icon: draft.icon.trim() || "tag", displayOrder: Number(draft.displayOrder) };
    try {
      if (draft.id) await apiFetch(`/api/v1/question-tags/${draft.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      else await apiFetch("/api/v1/question-tags", { method: "POST", body: JSON.stringify(payload) });
      setDrawer(false); setDraft(blank); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được nhãn."); }
    finally { setSaving(false); }
  };

  const toggle = async (tag: QuestionTag) => {
    const next: TagStatus = tag.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    if (next === "DISABLED" && usage(tag) > 0 && !window.confirm(`Nhãn đang được ${usage(tag)} cấu hình sử dụng. Tắt nhãn sẽ giữ nguyên dữ liệu hiện tại. Tiếp tục?`)) return;
    setError("");
    try { await apiFetch(`/api/v1/question-tags/${tag.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) }); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không đổi được trạng thái nhãn."); }
  };

  const remove = async (tag: QuestionTag) => {
    if (usage(tag) > 0) return;
    if (!window.confirm(`Xóa nhãn “${tag.name}”?`)) return;
    setError("");
    try { await apiFetch(`/api/v1/question-tags/${tag.id}`, { method: "DELETE" }); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không xóa được nhãn."); }
  };

  return <div className={`${styles.page} ${styles.widePage}`}>
    <header className={styles.heading}><div><div className={styles.eyebrow}><span className={styles.dot}/>QUẢN LÝ CÂU HỎI <span> / </span> NHÃN THEO MÔN</div><h1>Nhãn câu hỏi</h1><p>Tổ chức câu hỏi theo nội dung của môn học. Một nhãn có thể dùng cho nhiều cấu hình.</p></div><div className={styles.headingActions}><span className={styles.summary}><strong>{subject?.code ?? "—"}</strong> {subject?.name ?? "Chưa chọn môn"}</span><button className="primary-button" type="button" onClick={openNew} disabled={!subject}><Plus size={15}/> Tạo nhãn</button></div></header>
    {subjectLoading ? <div className={styles.loading}><LoaderCircle className="spin" size={19}/> Đang tải môn học…</div> : !subject ? <div className={styles.noSubject}><CircleHelp size={17}/> Chưa chọn môn học. Hãy mở <Link href="/">trang chọn môn</Link> rồi vào lại trang này.</div> : <>
      <div className={styles.toolbar}><label className={styles.search}><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo tên, mã hoặc mô tả…"/></label><select className={styles.select} aria-label="Lọc trạng thái" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}><option value="">Mọi trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="DISABLED">Đã tắt</option></select><span className={styles.filterNote}>{visible.length} / {rows.length} nhãn · {subject.code}</span></div>
      {error && <div className={styles.error} role="alert">{error}</div>}
      {loading ? <div className={styles.loading}><LoaderCircle className="spin" size={19}/> Đang tải nhãn…</div> : visible.length === 0 ? <div className={styles.empty}><Tags size={25}/><strong>{rows.length ? "Không tìm thấy nhãn phù hợp" : "Môn học chưa có nhãn"}</strong><p>{rows.length ? "Thử từ khóa khác hoặc đổi bộ lọc trạng thái." : "Tạo các nhãn phù hợp với môn học này. Nhãn không tạo cấu trúc cha con cho dạng câu hỏi."}</p>{!rows.length && <button className="primary-button" type="button" onClick={openNew}><Plus size={14}/> Tạo nhãn đầu tiên</button>}</div> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Nhãn</th><th>Mã</th><th>Mô tả</th><th>Số cấu hình</th><th>Thứ tự</th><th>Trạng thái</th><th style={{ textAlign: "right" }}>Thao tác</th></tr></thead><tbody>{visible.map((tag) => <tr key={tag.id}><td><span className={styles.mainName}><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: tag.color || "#2d8974", marginRight: 8 }}/> {tag.name}</span></td><td><code className={styles.code}>{tag.code}</code></td><td>{tag.description || <span className={styles.sub}>Chưa có mô tả</span>}</td><td><span className={styles.chip}>{usage(tag)} cấu hình</span></td><td>{tag.displayOrder}</td><td><span className={`${styles.status} ${tag.status === "DISABLED" ? styles.inactive : ""}`}>{tag.status === "ACTIVE" ? "Đang hoạt động" : "Đã tắt"}</span></td><td><div className={styles.actions}><button type="button" title="Chỉnh sửa" aria-label={`Chỉnh sửa ${tag.name}`} onClick={() => openEdit(tag)}><Pencil size={14}/></button><button type="button" title={tag.status === "ACTIVE" ? "Tắt nhãn" : "Kích hoạt nhãn"} aria-label={tag.status === "ACTIVE" ? `Tắt ${tag.name}` : `Kích hoạt ${tag.name}`} onClick={() => void toggle(tag)}><Archive size={14}/></button><button className={styles.danger} type="button" title={usage(tag) ? "Nhãn đang được sử dụng" : "Xóa nhãn"} aria-label={`Xóa ${tag.name}`} disabled={usage(tag) > 0} onClick={() => void remove(tag)}><Trash2 size={14}/></button></div></td></tr>)}</tbody></table></div>}
    </>}
    {drawer && typeof document !== "undefined" && createPortal(<div className={`${styles.overlay} ${styles.tagOverlay}`} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDrawer(false); }}><aside className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="tag-drawer-title"><header className={styles.drawerHead}><div><h2 id="tag-drawer-title">{draft.id ? "Chỉnh sửa nhãn" : "Tạo nhãn môn học"}</h2><p>{subject?.name} · Mã nhãn là duy nhất trong môn học</p></div><button className={styles.close} type="button" aria-label="Đóng" onClick={() => setDrawer(false)}><X size={17}/></button></header><form onSubmit={(event) => void save(event)}><div className={styles.form}><div className={styles.field}><label htmlFor="tag-code">Mã nhãn</label><input id="tag-code" required maxLength={40} value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value.replace(/[^a-zA-Z0-9_ -]/g, "") })} placeholder="VD: LISTENING"/></div><div className={styles.field}><label htmlFor="tag-name">Tên nhãn</label><input id="tag-name" required maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Tên hiển thị"/></div><div className={`${styles.field} ${styles.full}`}><label htmlFor="tag-description">Mô tả</label><textarea id="tag-description" maxLength={500} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Mô tả ngắn mục đích của nhãn"/></div><div className={styles.field}><label htmlFor="tag-color">Màu nhãn</label><input id="tag-color" type="color" value={draft.color} onChange={(event) => setDraft({ ...draft, color: event.target.value })}/></div><div className={styles.field}><label htmlFor="tag-icon">Biểu tượng</label><input id="tag-icon" maxLength={40} value={draft.icon} onChange={(event) => setDraft({ ...draft, icon: event.target.value })} placeholder="tag"/></div><div className={styles.field}><label htmlFor="tag-order">Thứ tự hiển thị</label><input id="tag-order" type="number" min="0" step="1" value={draft.displayOrder} onChange={(event) => setDraft({ ...draft, displayOrder: event.target.value })}/></div></div><div className={styles.formActions}><button className={styles.secondary} type="button" onClick={() => setDrawer(false)}>Hủy</button><button className={styles.primary} type="submit" disabled={saving}>{saving ? <LoaderCircle className="spin" size={14}/> : <Check size={14}/>} {saving ? "Đang lưu…" : "Lưu nhãn"}</button></div></form></aside></div>, document.body)}
  </div>;
}
