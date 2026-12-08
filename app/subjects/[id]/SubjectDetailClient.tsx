"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Boxes, ChevronDown, FileQuestion, LoaderCircle, Pencil, X } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";
import { labelForSkill, type Difficulty, type ItemType, type SkillTag } from "@/lib/questions";
import type { Subject, SubjectDetail } from "@/lib/subjects";
import { invalidateSubjectCache } from "@/lib/subject-workspace";

const messageFor = (e: unknown) => e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Không kết nối được với API.";
type UnitQuestion = { id: number; itemNo: number; type: ItemType; skillTag: SkillTag; promptText: string | null; maxPoints: number | string; difficulty: Difficulty | null; responseMode: "SPEAK_ALOUD" | "WRITE" };
type UnitDetailResponse = { items: UnitQuestion[] };
const questionTypeLabels: Record<ItemType, string> = { BLANK: "Điền từ", QUESTION: "Câu hỏi", WRITING: "Bài viết", REPRODUCTION: "Tái hiện", ROLE_PLAY: "Đóng vai", FOLLOW_UP: "Phỏng vấn" };
const difficultyLabels: Record<Difficulty, string> = { EASY: "Dễ", AVERAGE: "Trung bình", CHALLENGING: "Nâng cao" };

export default function SubjectDetailClient({ subjectId }: { subjectId: string }) {
  const router = useRouter();
  const id = Number(subjectId);
  const [subject, setSubject] = useState<SubjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openUnitId, setOpenUnitId] = useState<number | null>(null);
  const [unitQuestions, setUnitQuestions] = useState<Record<number, UnitQuestion[]>>({});
  const [unitQuestionsLoading, setUnitQuestionsLoading] = useState<Record<number, boolean>>({});
  const [unitQuestionsError, setUnitQuestionsError] = useState<Record<number, string>>({});
  const unitRequests = useRef(new Set<number>());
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
    try { await apiFetch<Subject>(`/api/v1/subjects/${id}`, { method: "PATCH", body: JSON.stringify(body) }); invalidateSubjectCache(); setEditing(false); await load(); }
    catch (cause) { setError(messageFor(cause)); } finally { setSaving(false); }
  }
  async function toggleUnit(unitId: number) {
    if (openUnitId === unitId && !unitQuestionsError[unitId]) { setOpenUnitId(null); return; }
    setOpenUnitId(unitId);
    if (unitQuestions[unitId] !== undefined || unitRequests.current.has(unitId)) return;
    unitRequests.current.add(unitId);
    setUnitQuestionsLoading((current) => ({ ...current, [unitId]: true }));
    setUnitQuestionsError((current) => ({ ...current, [unitId]: "" }));
    try {
      const detail = await apiFetch<UnitDetailResponse>(`/api/v1/units/${unitId}`);
      setUnitQuestions((current) => ({ ...current, [unitId]: detail.items ?? [] }));
    } catch (cause) {
      setUnitQuestionsError((current) => ({ ...current, [unitId]: messageFor(cause) }));
    } finally {
      unitRequests.current.delete(unitId);
      setUnitQuestionsLoading((current) => ({ ...current, [unitId]: false }));
    }
  }
  function renderUnit(unit: SubjectDetail["unassignedUnits"][number]) {
    const isOpen = openUnitId === unit.id;
    const questions = unitQuestions[unit.id];
    return <div className={`subject-unit-entry${isOpen ? " is-open" : ""}`} key={unit.id}>
      <button type="button" className="subject-unit-row" aria-expanded={isOpen} aria-controls={`unit-questions-${unit.id}`} onClick={() => void toggleUnit(unit.id)}>
        <span className="unit-chip">U{unit.unitNo}</span>
        <span className="subject-unit-title">{unit.unitName}</span>
        <span className="subject-unit-counts"><span>{unit._count?.parts ?? 0} đề</span><span>{unit._count?.items ?? 0} câu hỏi</span></span>
        <ChevronDown className="unit-row-chevron" size={17} aria-hidden="true" />
      </button>
      <div id={`unit-questions-${unit.id}`} className={`subject-unit-detail${isOpen ? " is-open" : ""}`} aria-hidden={!isOpen} inert={!isOpen}>
        <div className="subject-unit-detail-inner">
          {unitQuestionsLoading[unit.id] ? <div className="unit-questions-state"><LoaderCircle className="unit-questions-spinner" size={17} />Đang tải câu hỏi...</div>
            : unitQuestionsError[unit.id] ? <div className="unit-questions-state unit-questions-error"><span>{unitQuestionsError[unit.id]}</span><button type="button" onClick={() => { setUnitQuestionsError((current) => ({ ...current, [unit.id]: "" })); void toggleUnit(unit.id); }}>Thử lại</button></div>
              : questions?.length ? <div className="unit-questions-list">{questions.map((question, index) => <article className="unit-question-card" key={question.id}>
                <span className="unit-question-index">{String(index + 1).padStart(2, "0")}</span>
                <span className={`unit-question-icon ${question.type.toLowerCase()}`}><FileQuestion size={16} /></span>
                <div className="unit-question-copy"><div className="unit-question-meta"><span className={`type-pill ${question.type.toLowerCase()}`}>{questionTypeLabels[question.type]}</span><span>{labelForSkill(question.skillTag)}</span>{question.difficulty && <span>{difficultyLabels[question.difficulty]}</span>}</div><p>{question.promptText || "Câu hỏi chưa có nội dung."}</p></div>
                <span className="unit-question-points">{Number(question.maxPoints).toLocaleString("vi-VN")} điểm</span>
              </article>)}</div>
                : <div className="unit-questions-state"><FileQuestion size={17} />Unit này chưa có câu hỏi.</div>}
        </div>
      </div>
    </div>;
  }
  return <WorkspacePageFrame active="subjects" title="Chi tiết môn học">{() => <div className="content-wrap">
    <Link href="/subjects" className="back-link"><ArrowLeft size={15}/>Quay lại danh sách môn học</Link>
    {error&&<div className="api-error" role="alert">{error}{!loading&&<button className="text-button" onClick={()=>router.push("/subjects")}>Về danh sách</button>}</div>}
    {loading?<section className="question-panel management-panel"><div className="empty-state">Đang tải thông tin môn học...</div></section>:subject&&<>
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot"/>{subject.code}<span className="eyebrow-separator">/</span>MÔN HỌC</div><h1>{subject.name}</h1><p>{subject.description||"Chưa có mô tả cho môn học này."}</p><span className={`status-pill ${subject.isActive?"status-active":"status-inactive"}`}>{subject.isActive?"Đang hoạt động":"Đã tắt"}</span></div><div className="heading-actions"><button className="secondary-button" onClick={()=>router.push(`/topics?subjectId=${subject.id}`)}><Boxes size={16}/>Quản lý chủ đề & Unit</button><button className="primary-button" onClick={()=>setEditing(true)}><Pencil size={15}/>Chỉnh sửa</button></div></div>
      <section className="stats-grid subject-detail-stats"><article className="stat-card"><div className="stat-top"><span>Chủ đề</span><span className="stat-icon violet"><Boxes size={17}/></span></div><div className="stat-value">{subject._count.topics}<span className="stat-unit">chủ đề</span></div></article><article className="stat-card"><div className="stat-top"><span>Unit</span><span className="stat-icon blue"><BookOpen size={17}/></span></div><div className="stat-value">{subject._count.units}<span className="stat-unit">Unit</span></div></article><article className="stat-card"><div className="stat-top"><span>Bộ đề thi</span><span className="stat-icon mint"><BookOpen size={17}/></span></div><div className="stat-value">{subject._count.examForms}<span className="stat-unit">đề</span></div></article></section>
      <section className="subject-topic-list">{subject.topics.map(topic=><article className="question-panel management-panel subject-topic-card" key={topic.id}><div className="panel-heading"><div><div className="panel-title-line"><span className="exam-code">{topic.code}</span><span className={`status-pill ${topic.isActive?"status-active":"status-inactive"}`}>{topic.isActive?"Đang hoạt động":"Đã tắt"}</span></div><h2>{topic.name}</h2><p>{topic.description||"Chưa có mô tả."}</p></div><span className="count-pill">{topic.units.length} Unit</span></div><div className="subject-units">{topic.units.length?topic.units.map(renderUnit):<div className="empty-state">Chủ đề này chưa có Unit.</div>}</div></article>)}
        {subject.unassignedUnits.length>0&&<article className="question-panel management-panel subject-topic-card"><div className="panel-heading"><div><div className="panel-title-line"><span className="exam-code">CHƯA GÁN</span></div><h2>Unit chưa gán chủ đề</h2><p>Các Unit thuộc môn học này nhưng chưa gắn với chủ đề.</p></div><span className="count-pill">{subject.unassignedUnits.length} Unit</span></div><div className="subject-units">{subject.unassignedUnits.map(renderUnit)}</div></article>}
        {!subject.topics.length&&!subject.unassignedUnits.length&&<section className="question-panel management-panel"><div className="empty-state">Môn học chưa có chủ đề hoặc Unit.</div></section>}
      </section>
    </>}
    {editing&&subject&&<div className="modal-backdrop"><section className="question-modal management-modal" role="dialog" aria-modal="true" aria-labelledby="subject-edit-title"><div className="modal-header"><div><span className="modal-kicker">SUBJECT</span><h2 id="subject-edit-title">Chỉnh sửa môn học</h2></div><button className="icon-button" onClick={()=>setEditing(false)} aria-label="Đóng"><X size={17}/></button></div><form onSubmit={e=>void save(e)}><div className="form-grid"><label>Mã môn<input name="code" required maxLength={20} defaultValue={subject.code}/></label><label>Tên môn<input name="name" required maxLength={150} defaultValue={subject.name}/></label><label className="form-full">Mô tả<textarea name="description" defaultValue={subject.description??""}/></label><label className="management-checkbox form-full"><input name="isActive" type="checkbox" defaultChecked={subject.isActive}/> Đang hoạt động</label></div><div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setEditing(false)}>Hủy</button><button className="primary-button" disabled={saving}>{saving?"Đang lưu...":"Lưu môn học"}</button></div></form></section></div>}
  </div>}</WorkspacePageFrame>;
}
