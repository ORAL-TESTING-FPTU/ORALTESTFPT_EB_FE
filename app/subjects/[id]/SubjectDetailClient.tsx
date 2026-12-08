"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Boxes, Pencil, X } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";
import type { Subject, SubjectDetail } from "@/lib/subjects";

const messageFor = (e: unknown) => e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Không kết nối được với API.";

export default function SubjectDetailClient({ subjectId }: { subjectId: string }) {
  const router = useRouter();
  const id = Number(subjectId);
  const [subject, setSubject] = useState<SubjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    if (!Number.isSafeInteger(id) || id < 1) { setError("Mã môn học không hợp lệ."); setLoading(false); return; }
    setLoading(true); setError("");
    try { setSubject(await apiFetch<SubjectDetail>(`/api/v1/subjects/${id}`)); }
    catch (cause) { setSubject(null); setError(cause instanceof ApiError && cause.status === 404 ? "Không tìm thấy môn học." : messageFor(cause)); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!subject) return; const values = new FormData(event.currentTarget);
    const body = { code: String(values.get("code")).trim().toUpperCase(), name: String(values.get("name")).trim(), description: String(values.get("description")).trim() || null, isActive: values.get("isActive") === "on" };
    setSaving(true); setError("");
    try { await apiFetch<Subject>(`/api/v1/subjects/${id}`, { method: "PATCH", body: JSON.stringify(body) }); setEditing(false); await load(); }
    catch (cause) { setError(messageFor(cause)); } finally { setSaving(false); }
  }
  return <WorkspacePageFrame active="subjects" title="Chi tiết môn học">{() => <div className="content-wrap">
    <Link href="/subjects" className="back-link"><ArrowLeft size={15}/>Quay lại danh sách môn học</Link>
    {error&&<div className="api-error" role="alert">{error}{!loading&&<button className="text-button" onClick={()=>router.push("/subjects")}>Về danh sách</button>}</div>}
    {loading?<section className="question-panel management-panel"><div className="empty-state">Đang tải thông tin môn học...</div></section>:subject&&<>
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot"/>{subject.code}<span className="eyebrow-separator">/</span>MÔN HỌC</div><h1>{subject.name}</h1><p>{subject.description||"Chưa có mô tả cho môn học này."}</p><span className={`status-pill ${subject.isActive?"status-active":"status-inactive"}`}>{subject.isActive?"Đang hoạt động":"Đã tắt"}</span></div><div className="heading-actions"><button className="secondary-button" onClick={()=>router.push(`/topics?subjectId=${subject.id}`)}><Boxes size={16}/>Quản lý chủ đề & Unit</button><button className="primary-button" onClick={()=>setEditing(true)}><Pencil size={15}/>Chỉnh sửa</button></div></div>
      <section className="stats-grid"><article className="stat-card"><div className="stat-top"><span>Chủ đề</span><span className="stat-icon violet"><Boxes size={17}/></span></div><div className="stat-value">{subject._count.topics}<span className="stat-unit">chủ đề</span></div></article><article className="stat-card"><div className="stat-top"><span>Unit</span><span className="stat-icon blue"><BookOpen size={17}/></span></div><div className="stat-value">{subject._count.units}<span className="stat-unit">Unit</span></div></article><article className="stat-card"><div className="stat-top"><span>Bộ đề thi</span><span className="stat-icon mint"><BookOpen size={17}/></span></div><div className="stat-value">{subject._count.examForms}<span className="stat-unit">đề</span></div></article></section>
      <section className="subject-topic-list">{subject.topics.map(topic=><article className="question-panel management-panel subject-topic-card" key={topic.id}><div className="panel-heading"><div><div className="panel-title-line"><span className="exam-code">{topic.code}</span><span className={`status-pill ${topic.isActive?"status-active":"status-inactive"}`}>{topic.isActive?"Đang hoạt động":"Đã tắt"}</span></div><h2>{topic.name}</h2><p>{topic.description||"Chưa có mô tả."}</p></div><span className="count-pill">{topic.units.length} Unit</span></div><div className="subject-units">{topic.units.length?topic.units.map(unit=><div className="subject-unit-row" key={unit.id}><span className="unit-chip">U{unit.unitNo}</span><b>{unit.unitName}</b><span>{unit._count?.parts??0} đề</span><span>{unit._count?.items??0} câu hỏi</span></div>):<div className="empty-state">Chủ đề này chưa có Unit.</div>}</div></article>)}
        {subject.unassignedUnits.length>0&&<article className="question-panel management-panel subject-topic-card"><div className="panel-heading"><div><div className="panel-title-line"><span className="exam-code">CHƯA GÁN</span></div><h2>Unit chưa gán chủ đề</h2><p>Các Unit thuộc môn học này nhưng chưa gắn với chủ đề.</p></div><span className="count-pill">{subject.unassignedUnits.length} Unit</span></div><div className="subject-units">{subject.unassignedUnits.map(unit=><div className="subject-unit-row" key={unit.id}><span className="unit-chip">U{unit.unitNo}</span><b>{unit.unitName}</b><span>{unit._count?.parts??0} đề</span><span>{unit._count?.items??0} câu hỏi</span></div>)}</div></article>}
        {!subject.topics.length&&!subject.unassignedUnits.length&&<section className="question-panel management-panel"><div className="empty-state">Môn học chưa có chủ đề hoặc Unit.</div></section>}
      </section>
    </>}
    {editing&&subject&&<div className="modal-backdrop"><section className="question-modal management-modal" role="dialog" aria-modal="true" aria-labelledby="subject-edit-title"><div className="modal-header"><div><span className="modal-kicker">SUBJECT</span><h2 id="subject-edit-title">Chỉnh sửa môn học</h2></div><button className="icon-button" onClick={()=>setEditing(false)} aria-label="Đóng"><X size={17}/></button></div><form onSubmit={e=>void save(e)}><div className="form-grid"><label>Mã môn<input name="code" required maxLength={20} defaultValue={subject.code}/></label><label>Tên môn<input name="name" required maxLength={150} defaultValue={subject.name}/></label><label className="form-full">Mô tả<textarea name="description" defaultValue={subject.description??""}/></label><label className="management-checkbox form-full"><input name="isActive" type="checkbox" defaultChecked={subject.isActive}/> Đang hoạt động</label></div><div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setEditing(false)}>Hủy</button><button className="primary-button" disabled={saving}>{saving?"Đang lưu...":"Lưu môn học"}</button></div></form></section></div>}
  </div>}</WorkspacePageFrame>;
}
