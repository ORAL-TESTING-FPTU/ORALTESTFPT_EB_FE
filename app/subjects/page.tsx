"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Boxes, GraduationCap, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";
import type { Subject } from "@/lib/subjects";
import { invalidateSubjectCache, setSubjectWorkspaceCookie } from "@/lib/subject-workspace";

const messageFor = (error: unknown) => error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không kết nối được với API.";

export default function SubjectsPage() {
  const router = useRouter();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Subject | "new" | null>(null);
  const [deletingSubject, setDeletingSubject] = useState<Subject | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setSubjects(await apiFetch<Subject[]>("/api/v1/subjects")); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  const filtered = useMemo(() => subjects.filter((s) => `${s.code} ${s.name} ${s.description ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())), [subjects, search]);
  const totals = subjects.reduce((a, s) => ({ topics: a.topics + s._count.topics, units: a.units + s._count.units }), { topics: 0, units: 0 });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    const body = { code: String(values.get("code")).trim().toUpperCase(), name: String(values.get("name")).trim(), description: String(values.get("description")).trim() || null, isActive: values.get("isActive") === "on" };
    setSaving(true); setError("");
    try {
      if (editing === "new") await apiFetch<Subject>("/api/v1/subjects", { method: "POST", body: JSON.stringify(body) });
      else if (editing) await apiFetch<Subject>(`/api/v1/subjects/${editing.id}`, { method: "PATCH", body: JSON.stringify(body) });
      invalidateSubjectCache();
      setEditing(null); await load();
    } catch (cause) { setError(messageFor(cause)); }
    finally { setSaving(false); }
  }
  async function toggle(subject: Subject) {
    setError(""); try { await apiFetch<Subject>(`/api/v1/subjects/${subject.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !subject.isActive }) }); invalidateSubjectCache(); await load(); }
    catch (cause) { setError(messageFor(cause)); }
  }
  async function remove() {
    if (!deletingSubject) return; setDeleting(true); setError("");
    try { await apiFetch<void>(`/api/v1/subjects/${deletingSubject.id}`, { method: "DELETE" }); invalidateSubjectCache(); setDeletingSubject(null); await load(); }
    catch (cause) { setError(messageFor(cause)); setDeletingSubject(null); }
    finally { setDeleting(false); }
  }

  return <WorkspacePageFrame active="subjects" title="Môn học">{() => <div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" />DANH MỤC HỌC TẬP</div><h1>Quản lý môn học</h1><p>Quản lý môn học, chủ đề và Unit trong không gian học thuật.</p></div><div className="heading-actions"><button className="primary-button" onClick={() => setEditing("new")}><Plus size={16} />Thêm môn học</button></div></div>
    {error && <div className="api-error" role="alert">{error}</div>}
    <section className="stats-grid"><article className="stat-card"><div className="stat-top"><span>Tổng môn</span><span className="stat-icon violet"><GraduationCap size={17}/></span></div><div className="stat-value">{subjects.length}<span className="stat-unit">môn</span></div><div className="stat-foot">Trong danh mục</div></article><article className="stat-card"><div className="stat-top"><span>Đang hoạt động</span><span className="stat-icon mint"><GraduationCap size={17}/></span></div><div className="stat-value">{subjects.filter(s=>s.isActive).length}<span className="stat-unit">môn</span></div><div className="stat-foot">Có thể sử dụng</div></article><article className="stat-card"><div className="stat-top"><span>Tổng chủ đề</span><span className="stat-icon blue"><Boxes size={17}/></span></div><div className="stat-value">{totals.topics}<span className="stat-unit">chủ đề</span></div><div className="stat-foot">Tất cả môn học</div></article><article className="stat-card"><div className="stat-top"><span>Tổng Unit</span><span className="stat-icon amber"><BookOpen size={17}/></span></div><div className="stat-value">{totals.units}<span className="stat-unit">Unit</span></div><div className="stat-foot">Tất cả môn học</div></article></section>
    <section className="question-panel management-panel"><div className="panel-heading"><div><div className="panel-title-line"><h2>Danh sách môn học</h2><span className="count-pill">{filtered.length}</span></div><p>Chọn môn học để xem chi tiết và nội dung liên quan.</p></div><label className="table-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tìm mã, tên hoặc mô tả..."/></label></div>
      <div className="table-scroll"><table className="mobile-card-table management-table subject-table"><thead><tr><th>MÃ MÔN</th><th>TÊN MÔN</th><th>MÔ TẢ</th><th>CHỦ ĐỀ</th><th>UNIT</th><th>TRẠNG THÁI</th><th>THAO TÁC</th></tr></thead><tbody>
        {filtered.map(s=><tr key={s.id} className="subject-row-link" tabIndex={0} onClick={()=>router.push(`/subjects/${s.id}`)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();router.push(`/subjects/${s.id}`)}}}><td data-label="Mã môn"><button className="exam-code subject-link" onClick={()=>router.push(`/subjects/${s.id}`)}>{s.code}</button></td><td data-label="Tên môn"><button className="subject-name-link" onClick={()=>router.push(`/subjects/${s.id}`)}>{s.name}</button></td><td data-label="Mô tả" className="management-muted">{s.description || "—"}</td><td data-label="Chủ đề">{s._count.topics}</td><td data-label="Unit">{s._count.units}</td><td data-label="Trạng thái"><span className={`status-pill ${s.isActive?"status-active":"status-inactive"}`}>{s.isActive?"Đang hoạt động":"Đã tắt"}</span></td><td data-label="Thao tác" onClick={e=>e.stopPropagation()}><div className="management-actions">{s.isActive&&<button title={`Vào không gian ${s.code}`} onClick={()=>{setSubjectWorkspaceCookie(s.id);router.push("/")}}>Vào không gian</button>}<button title="Chỉnh sửa" aria-label={`Sửa ${s.code}`} onClick={()=>setEditing(s)}><Pencil size={14}/></button><button title={s.isActive?"Tắt môn học":"Bật môn học"} onClick={()=>void toggle(s)}>{s.isActive?"Tắt":"Bật"}</button><button title="Xóa" aria-label={`Xóa ${s.code}`} onClick={()=>setDeletingSubject(s)}><Trash2 size={14}/></button></div></td></tr>)}
        {loading&&<tr><td colSpan={7}><div className="empty-state">Đang tải môn học...</div></td></tr>}{!loading&&filtered.length===0&&<tr><td colSpan={7}><div className="empty-state">{error?"Không tải được danh sách môn học.":search?"Không tìm thấy môn học phù hợp.":"Chưa có môn học."}</div></td></tr>}
      </tbody></table></div>
    </section>
    {editing&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setEditing(null)}}><section className="question-modal management-modal" role="dialog" aria-modal="true" aria-labelledby="subject-title"><div className="modal-header"><div><span className="modal-kicker">SUBJECT</span><h2 id="subject-title">{editing==="new"?"Thêm môn học":"Chỉnh sửa môn học"}</h2><p>Mã môn được chuẩn hóa thành chữ in hoa.</p></div><button className="icon-button" onClick={()=>setEditing(null)} aria-label="Đóng"><X size={17}/></button></div><form onSubmit={e=>void save(e)}><div className="form-grid"><label>Mã môn<input name="code" required maxLength={20} autoCapitalize="characters" defaultValue={editing==="new"?"":editing.code} onChange={e=>{const p=e.currentTarget.selectionStart;e.currentTarget.value=e.currentTarget.value.toUpperCase();e.currentTarget.setSelectionRange(p,p)}} placeholder="Ví dụ: ENG101"/></label><label>Tên môn<input name="name" required maxLength={150} defaultValue={editing==="new"?"":editing.name} placeholder="Tên môn học"/></label><label className="form-full">Mô tả<textarea name="description" defaultValue={editing==="new"?"":editing.description??""} placeholder="Mô tả ngắn"/></label><label className="management-checkbox form-full"><input name="isActive" type="checkbox" defaultChecked={editing==="new"||editing.isActive}/> Đang hoạt động</label></div><div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setEditing(null)}>Hủy</button><button className="primary-button" disabled={saving}>{saving?"Đang lưu...":"Lưu môn học"}</button></div></form></section></div>}
    {deletingSubject&&<ConfirmDeleteDialog title="Xóa môn học?" subject={`${deletingSubject.code} · ${deletingSubject.name}`} description="Môn học sẽ bị xóa khỏi danh mục." warning="Môn học có chủ đề, Unit hoặc bộ đề thi không thể xóa. Hãy tắt môn học nếu không còn sử dụng." confirmLabel="Xóa môn học" busy={deleting} onCancel={()=>setDeletingSubject(null)} onConfirm={()=>void remove()}/>}
  </div>}</WorkspacePageFrame>;
}
