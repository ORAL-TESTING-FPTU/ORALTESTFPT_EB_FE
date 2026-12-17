"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { BookOpenCheck, ChevronDown, CircleAlert, ClipboardCheck, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DropdownSelect from "@/components/DropdownSelect";
import { ApiError, apiFetch } from "@/lib/api";
import type { Subject } from "@/lib/subjects";
import styles from "./Rubrics.module.css";

type RubricLevel = { id: string; points: number; label: string; description: string };
type RubricCriterion = { id: string; name: string; description: string; maxPoints: number; levels: RubricLevel[] };
type Rubric = { id: number; subjectId: number; name: string; description: string | null; criteria: RubricCriterion[]; createdAt: string; updatedAt: string };
type RubricDraft = { id: number | null; name: string; description: string; criteria: RubricCriterion[] };

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const newLevel = (points: number, label: string): RubricLevel => ({ id: makeId(), points, label, description: "" });
const newCriterion = (): RubricCriterion => ({ id: makeId(), name: "", description: "", maxPoints: 1, levels: [newLevel(0, "Chưa đạt"), newLevel(1, "Đạt")] });
const newDraft = (): RubricDraft => ({ id: null, name: "", description: "", criteria: [newCriterion()] });
const errorMessage = (error: unknown) => error instanceof ApiError || error instanceof Error ? error.message : "Không tải được rubric.";

function RubricsContent() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [rubrics, setRubrics] = useState<Rubric[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingRubrics, setLoadingRubrics] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<RubricDraft | null>(null);
  const [expandedRubricId, setExpandedRubricId] = useState<number | null>(null);
  const rubricRequestId = useRef(0);

  const selectedSubject = useMemo(() => subjects.find((subject) => String(subject.id) === subjectId) ?? null, [subjects, subjectId]);
  const subjectOptions = useMemo(() => subjects.map((subject) => ({ value: String(subject.id), label: `${subject.code} · ${subject.name}${subject.isActive ? "" : " · Đã tắt"}` })), [subjects]);

  const loadSubjects = useCallback(async () => {
    setLoadingSubjects(true); setError("");
    try {
      const rows = await apiFetch<Subject[]>("/api/v1/subjects");
      setSubjects(rows);
      setSubjectId((current) => rows.some((row) => String(row.id) === current) ? current : String(rows.find((row) => row.isActive)?.id ?? rows[0]?.id ?? ""));
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setLoadingSubjects(false); }
  }, []);

  const loadRubrics = useCallback(async () => {
    if (!subjectId) return;
    const requestId = ++rubricRequestId.current;
    setLoadingRubrics(true); setError("");
    try {
      const rows = await apiFetch<Rubric[]>(`/api/v1/subjects/${subjectId}/rubrics`, { cache: "no-store" });
      if (requestId === rubricRequestId.current) setRubrics(rows);
    } catch (cause) {
      if (requestId === rubricRequestId.current) setError(errorMessage(cause));
    } finally {
      if (requestId === rubricRequestId.current) setLoadingRubrics(false);
    }
  }, [subjectId]);

  useEffect(() => { const timer = window.setTimeout(() => { void loadSubjects(); }, 0); return () => window.clearTimeout(timer); }, [loadSubjects]);
  useEffect(() => { const timer = window.setTimeout(() => { void loadRubrics(); }, 0); return () => window.clearTimeout(timer); }, [loadRubrics]);

  function editRubric(rubric?: Rubric) {
    setError(""); setNotice("");
    setDraft(rubric ? { id: rubric.id, name: rubric.name, description: rubric.description ?? "", criteria: rubric.criteria } : newDraft());
  }

  async function saveRubric(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !subjectId) return;
    setSaving(true); setError(""); setNotice("");
    const body = { name: draft.name.trim(), description: draft.description.trim() || null, criteria: draft.criteria.map((criterion) => ({ ...criterion, name: criterion.name.trim(), description: criterion.description.trim(), levels: criterion.levels.map((level) => ({ ...level, label: level.label.trim(), description: level.description.trim() })) })) };
    try {
      if (draft.id) await apiFetch(`/api/v1/subject-rubrics/${draft.id}`, { method: "PATCH", body: JSON.stringify(body) });
      else await apiFetch(`/api/v1/subjects/${subjectId}/rubrics`, { method: "POST", body: JSON.stringify(body) });
      setDraft(null); setNotice(draft.id ? "Đã cập nhật rubric." : "Đã tạo rubric."); await loadRubrics();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setSaving(false); }
  }

  async function deleteRubric(rubric: Rubric) {
    if (!window.confirm(`Xóa rubric “${rubric.name}” và toàn bộ tiêu chí bên trong?`)) return;
    setError(""); setNotice("");
    try { await apiFetch(`/api/v1/subject-rubrics/${rubric.id}`, { method: "DELETE" }); setNotice("Đã xóa rubric."); await loadRubrics(); }
    catch (cause) { setError(errorMessage(cause)); }
  }

  function updateCriterion(index: number, patch: Partial<RubricCriterion>) {
    setDraft((current) => current ? { ...current, criteria: current.criteria.map((criterion, row) => row === index ? { ...criterion, ...patch } : criterion) } : current);
  }

  function updateLevel(criterionIndex: number, levelIndex: number, patch: Partial<RubricLevel>) {
    setDraft((current) => current ? { ...current, criteria: current.criteria.map((criterion, row) => row === criterionIndex ? { ...criterion, levels: criterion.levels.map((level, index) => index === levelIndex ? { ...level, ...patch } : level) } : criterion) } : current);
  }

  const totalRubricPoints = (criteria: RubricCriterion[]) => criteria.reduce((total, criterion) => total + Number(criterion.maxPoints || 0), 0);

  return <div className={`content-wrap ${styles.page}`}>
    <header className={styles.header}>
      <div><div className="eyebrow"><span className="eyebrow-dot" />ĐÁNH GIÁ VÀ CHẤM ĐIỂM</div><h1>Rubric chấm bài</h1><p>Tạo bộ tiêu chí và mô tả mức điểm riêng cho từng môn học.</p></div>
      <button type="button" className="primary-button" onClick={() => editRubric()} disabled={!selectedSubject}><Plus size={15} />Tạo rubric</button>
    </header>

    <section className={styles.toolbar} aria-label="Chọn môn học">
      <div className={styles.subjectLabel}><BookOpenCheck size={17} /><span><b>Môn học</b><small>Rubric chỉ dùng trong môn đã chọn</small></span></div>
      <div className={styles.subjectSelect}>{loadingSubjects ? <span className={styles.loading}><LoaderCircle className="spin" size={16} /> Đang tải môn học…</span> : <DropdownSelect ariaLabel="Chọn môn học quản lý rubric" value={subjectId} onChange={(value) => { if (value === subjectId) return; rubricRequestId.current += 1; setSubjectId(value); setRubrics([]); setDraft(null); setNotice(""); }} options={subjectOptions} placeholder="Chọn môn học" disabled={!subjects.length} matchTriggerWidth />}</div>
    </section>

    {error && !draft && <div className={styles.error} role="alert"><CircleAlert size={16} /><span>{error}</span><button type="button" onClick={() => { if (subjects.length) void loadRubrics(); else void loadSubjects(); }}>Thử lại</button></div>}
    {notice && <div className={styles.notice} role="status">{notice}</div>}

    <section className={styles.panel}>
      <div className={styles.panelHead}><div><h2>{selectedSubject ? `${selectedSubject.code} · ${selectedSubject.name}` : "Rubric theo môn"}</h2><p>{selectedSubject ? "Bộ rubric và tiêu chí đánh giá của môn học này." : "Chọn môn học để xem rubric."}</p></div><span className={styles.count}>{rubrics.length}</span></div>
      {loadingRubrics ? <div className={styles.state}><LoaderCircle className="spin" size={19} />Đang tải rubric…</div> : !selectedSubject ? <div className={styles.state}><BookOpenCheck size={24} /><b>Chưa có môn học</b><span>Tạo hoặc kích hoạt môn học trước khi quản lý rubric.</span></div> : rubrics.length === 0 ? <div className={styles.state}><ClipboardCheck size={25} /><b>Môn này chưa có rubric</b><span>Tạo rubric đầu tiên, sau đó thêm tiêu chí và các mức điểm.</span><button type="button" className="primary-button" onClick={() => editRubric()}><Plus size={14} />Tạo rubric</button></div> : (
        <div className={styles.rubricList}>
          {rubrics.map((rubric) => <article className={styles.rubricCard} key={rubric.id}>
            <div className={styles.rubricMain}><div className={styles.rubricTitle}><h3>{rubric.name}</h3><span>{rubric.criteria.length} tiêu chí</span></div><p>{rubric.description || "Chưa có mô tả."}</p><div className={styles.rubricMeta}><b>Tổng tối đa {totalRubricPoints(rubric.criteria)} điểm</b><span>Cập nhật {new Date(rubric.updatedAt).toLocaleDateString("vi-VN")}</span></div>
              <div className={styles.criterionPreview}>{rubric.criteria.slice(0, 4).map((criterion) => <span key={criterion.id}>{criterion.name}<b>{criterion.maxPoints}đ</b></span>)}{rubric.criteria.length > 4 && <small>+{rubric.criteria.length - 4} tiêu chí</small>}</div>
              <button type="button" className={styles.detailToggle} aria-expanded={expandedRubricId === rubric.id} onClick={() => setExpandedRubricId((current) => current === rubric.id ? null : rubric.id)}><ChevronDown size={14} />{expandedRubricId === rubric.id ? "Thu gọn chi tiết" : "Xem chi tiết"}</button>
            </div>
            <div className={styles.actions}><button type="button" className="secondary-button" onClick={() => editRubric(rubric)}><Pencil size={14} />Sửa</button><button type="button" className={styles.deleteButton} onClick={() => void deleteRubric(rubric)} aria-label={`Xóa ${rubric.name}`} title="Xóa rubric"><Trash2 size={15} /></button></div>
            {expandedRubricId === rubric.id && <div className={styles.detailPanel}>
              {rubric.criteria.map((criterion, index) => <section className={styles.detailCriterion} key={criterion.id}>
                <header><b>{String(index + 1).padStart(2, "0")} · {criterion.name}</b><span>Tối đa {criterion.maxPoints} điểm</span></header>
                {criterion.description && <p>{criterion.description}</p>}
                <div className={styles.detailLevels}>{criterion.levels.map((level) => <article key={level.id}><b>{level.label}</b><strong>{level.points}đ</strong><p>{level.description || "Chưa có mô tả."}</p></article>)}</div>
              </section>)}
            </div>}
          </article>)}
        </div>
      )}
    </section>

    {draft && createPortal(<div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDraft(null); }}>
      <section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="rubric-editor-title">
        <header className={styles.editorHead}><div><span>RUBRIC · {selectedSubject?.code}</span><h2 id="rubric-editor-title">{draft.id ? "Chỉnh sửa rubric" : "Tạo rubric mới"}</h2><p>Mỗi tiêu chí có điểm tối đa và các mức điểm mô tả rõ cách đánh giá.</p></div><button type="button" className="icon-button" onClick={() => setDraft(null)} disabled={saving} aria-label="Đóng"><X size={18} /></button></header>
        {error && <div className={styles.editorError} role="alert">{error}</div>}
        <form className={styles.form} onSubmit={(event) => void saveRubric(event)}>
          <div className={styles.rubricFields}><label>Tên rubric<input required maxLength={150} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ví dụ: Speaking – đánh giá tổng quát" /></label><label>Mô tả<textarea maxLength={2000} rows={2} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Mục đích và phạm vi áp dụng" /></label></div>
          <div className={styles.criteriaHeading}><div><h3>Tiêu chí đánh giá</h3><p>Tổng điểm tối đa: <b>{totalRubricPoints(draft.criteria)}</b></p></div><button type="button" className="secondary-button" onClick={() => setDraft({ ...draft, criteria: [...draft.criteria, newCriterion()] })}><Plus size={14} />Thêm tiêu chí</button></div>
          <div className={styles.criteriaList}>{draft.criteria.map((criterion, criterionIndex) => <article className={styles.criterion} key={criterion.id}>
            <div className={styles.criterionHead}><span className={styles.criterionNumber}>{String(criterionIndex + 1).padStart(2, "0")}</span><b>Tiêu chí {criterionIndex + 1}</b><button type="button" className={styles.deleteButton} onClick={() => setDraft({ ...draft, criteria: draft.criteria.filter((_, index) => index !== criterionIndex) })} aria-label={`Xóa tiêu chí ${criterionIndex + 1}`} title="Xóa tiêu chí"><Trash2 size={14} /></button></div>
            <div className={styles.criterionFields}><label>Tên tiêu chí<input required maxLength={120} value={criterion.name} onChange={(event) => updateCriterion(criterionIndex, { name: event.target.value })} placeholder="Ví dụ: Độ trôi chảy" /></label><label>Điểm tối đa<input required type="number" min="0.01" max="999.99" step="0.01" value={criterion.maxPoints} onChange={(event) => updateCriterion(criterionIndex, { maxPoints: Number(event.target.value) })} /></label><label className={styles.wide}>Mô tả<textarea rows={2} maxLength={1000} value={criterion.description} onChange={(event) => updateCriterion(criterionIndex, { description: event.target.value })} placeholder="Nội dung được đánh giá theo tiêu chí này" /></label></div>
            <div className={styles.levelHeading}><b>Các mức điểm</b><button type="button" className={styles.textButton} onClick={() => updateCriterion(criterionIndex, { levels: [...criterion.levels, newLevel(criterion.maxPoints, "Mức mới")] })} disabled={criterion.levels.length >= 10}><Plus size={13} />Thêm mức</button></div>
            <div className={styles.levelList}>{criterion.levels.map((level, levelIndex) => <div className={styles.levelRow} key={level.id}>
              <label>Điểm<input type="number" min="0" max={criterion.maxPoints} step="0.01" value={level.points} onChange={(event) => updateLevel(criterionIndex, levelIndex, { points: Number(event.target.value) })} /></label>
              <label>Mức đánh giá<input required maxLength={80} value={level.label} onChange={(event) => updateLevel(criterionIndex, levelIndex, { label: event.target.value })} placeholder="Ví dụ: Tốt" /></label>
              <label>Mô tả<input required maxLength={1000} value={level.description} onChange={(event) => updateLevel(criterionIndex, levelIndex, { description: event.target.value })} placeholder="Dấu hiệu quan sát được ở mức này" /></label>
              <button type="button" className={styles.deleteButton} disabled={criterion.levels.length <= 2} onClick={() => updateCriterion(criterionIndex, { levels: criterion.levels.filter((_, index) => index !== levelIndex) })} aria-label={`Xóa mức ${level.label}`} title="Xóa mức"><X size={14} /></button>
            </div>)}</div>
          </article>)}</div>
          {!draft.criteria.length && <div className={styles.noCriteria}>Thêm ít nhất một tiêu chí để lưu rubric.</div>}
          <footer className={styles.formFooter}><span>{draft.criteria.length} tiêu chí · {totalRubricPoints(draft.criteria)} điểm tối đa</span><button type="button" className="secondary-button" onClick={() => setDraft(null)} disabled={saving}>Hủy</button><button type="submit" className="primary-button" disabled={saving || !draft.criteria.length}>{saving ? <><LoaderCircle className="spin" size={14} />Đang lưu</> : "Lưu rubric"}</button></footer>
        </form>
      </section>
    </div>, document.body)}
  </div>;
}

export default function RubricsPage() {
  return <WorkspacePageFrame active="rubrics" title="Rubric chấm bài" scope="system" requireAdmin allowManager>{() => <RubricsContent />}</WorkspacePageFrame>;
}
