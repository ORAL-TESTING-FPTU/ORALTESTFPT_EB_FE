"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { BookOpenCheck, ChevronDown, CircleAlert, ClipboardCheck, Copy, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";
import styles from "./Rubrics.module.css";

type RubricLevel = { id: string; points: number; label: string; description: string };
type RubricCriterion = { id: string; name: string; description: string; maxPoints: number; levels: RubricLevel[] };
type Rubric = { id: number; name: string; description: string | null; criteria: RubricCriterion[]; createdAt: string; updatedAt: string };
type RubricDraft = { id: number | null; name: string; description: string; criteria: RubricCriterion[] };

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const newLevel = (points: number, label: string): RubricLevel => ({ id: makeId(), points, label, description: "" });
const newCriterion = (): RubricCriterion => ({ id: makeId(), name: "", description: "", maxPoints: 1, levels: [newLevel(0, "Chưa đạt"), newLevel(1, "Đạt")] });
const newDraft = (): RubricDraft => ({ id: null, name: "", description: "", criteria: [newCriterion()] });
const errorMessage = (error: unknown) => error instanceof ApiError || error instanceof Error ? error.message : "Không tải được rubric.";
const WEIGHT_COLORS = ["#55C6A4", "#75B7F2", "#F4BE62", "#B78BD9", "#EC929E", "#96CD75"];
const MAX_RUBRIC_POINTS = 10;

const totalRubricPoints = (criteria: RubricCriterion[]) => criteria.reduce((total, criterion) => total + Number(criterion.maxPoints || 0), 0);

function apportionUnits(total: number, weights: number[]): number[] {
  if (!weights.length) return [];
  const positiveWeights = weights.map((weight) => Math.max(0, weight));
  const weightTotal = positiveWeights.reduce((sum, weight) => sum + weight, 0);
  const shares = weightTotal > 0 ? positiveWeights.map((weight) => total * weight / weightTotal) : weights.map(() => total / weights.length);
  const result = shares.map(Math.floor);
  let remainder = total - result.reduce((sum, units) => sum + units, 0);
  const priority = shares.map((share, index) => ({ index, fraction: share - Math.floor(share) })).sort((a, b) => b.fraction - a.fraction);
  for (let index = 0; remainder > 0; index = (index + 1) % priority.length) {
    result[priority[index].index] += 1;
    remainder -= 1;
  }
  return result;
}

function equalWeightsTenths(count: number): number[] {
  if (!count) return [];
  return apportionUnits(1000, Array.from({ length: count }, () => 1));
}

function weightsFromCriteria(criteria: RubricCriterion[]): number[] {
  const total = criteria.reduce((sum, criterion) => sum + Math.max(0, Number(criterion.maxPoints) || 0), 0);
  if (!criteria.length || total <= 0) return equalWeightsTenths(criteria.length);
  const weights = apportionUnits(1000, criteria.map((criterion) => Math.max(0, Number(criterion.maxPoints) || 0)));
  for (let index = 0; index < weights.length; index += 1) {
    if (weights[index] === 0) {
      const donor = weights.indexOf(Math.max(...weights));
      if (donor >= 0 && weights[donor] > 1) { weights[donor] -= 1; weights[index] = 1; }
    }
  }
  return weights;
}

function redistributeWeight(weights: number[], selectedIndex: number, requestedTenths: number): number[] {
  if (weights.length <= 1) return weights.length ? [1000] : [];
  const selectedWeight = Math.max(1, Math.min(1000 - weights.length + 1, requestedTenths));
  const otherIndexes = weights.map((_, index) => index).filter((index) => index !== selectedIndex);
  const otherWeights = otherIndexes.map((index) => Math.max(0, weights[index] - 1));
  const extras = apportionUnits(1000 - selectedWeight - otherIndexes.length, otherWeights);
  const next = weights.map(() => 1);
  next[selectedIndex] = selectedWeight;
  otherIndexes.forEach((index, position) => { next[index] += extras[position]; });
  return next;
}

function criteriaWithWeights(criteria: RubricCriterion[], weightsTenths: number[]): RubricCriterion[] {
  const totalCents = Math.round(criteria.reduce((sum, criterion) => sum + Number(criterion.maxPoints || 0), 0) * 100);
  const pointsCents = apportionUnits(totalCents, weightsTenths);
  return criteria.map((criterion, index) => {
    const maxPoints = pointsCents[index] / 100;
    const scale = criterion.maxPoints > 0 ? maxPoints / criterion.maxPoints : 0;
    return {
      ...criterion,
      maxPoints,
      levels: criterion.levels.map((level) => ({ ...level, points: Math.round(level.points * scale * 100) / 100 })),
    };
  });
}

const sameWeights = (left: number[], right: number[]) => left.length === right.length && left.every((weight, index) => weight === right[index]);

function RubricsContent({ role }: { role: "ADMIN" | "MANAGER" | "LECTURER" }) {
  const canManage = role === "ADMIN";
  const [rubrics, setRubrics] = useState<Rubric[]>([]);
  const [loadingRubrics, setLoadingRubrics] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<RubricDraft | null>(null);
  const [expandedRubricIds, setExpandedRubricIds] = useState<Set<number>>(() => new Set());
  const [selectedCriterionByRubric, setSelectedCriterionByRubric] = useState<Record<number, string>>({});
  const [weightDrafts, setWeightDrafts] = useState<Record<number, number[]>>({});
  const rubricRequestId = useRef(0);

  const loadRubrics = useCallback(async () => {
    const requestId = ++rubricRequestId.current;
    setLoadingRubrics(true); setError("");
    try {
      const rows = await apiFetch<Rubric[]>("/api/v1/rubrics", { cache: "no-store" });
      if (requestId === rubricRequestId.current) setRubrics(rows);
    } catch (cause) {
      if (requestId === rubricRequestId.current) setError(errorMessage(cause));
    } finally {
      if (requestId === rubricRequestId.current) setLoadingRubrics(false);
    }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => { void loadRubrics(); }, 0); return () => window.clearTimeout(timer); }, [loadRubrics]);

  function editRubric(rubric?: Rubric) {
    setError(""); setNotice("");
    setDraft(rubric ? { id: rubric.id, name: rubric.name, description: rubric.description ?? "", criteria: rubric.criteria } : newDraft());
  }

  async function saveRubric(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    if (totalRubricPoints(draft.criteria) > MAX_RUBRIC_POINTS + 0.000000001) {
      setError(`Tổng điểm tối đa của rubric không được vượt quá ${MAX_RUBRIC_POINTS} điểm.`);
      return;
    }
    setSaving(true); setError(""); setNotice("");
    const body = { name: draft.name.trim(), description: draft.description.trim() || null, criteria: draft.criteria.map((criterion) => ({ ...criterion, name: criterion.name.trim(), description: criterion.description.trim(), levels: criterion.levels.map((level) => ({ ...level, label: level.label.trim(), description: level.description.trim() })) })) };
    try {
      if (draft.id) await apiFetch(`/api/v1/rubrics/${draft.id}`, { method: "PATCH", body: JSON.stringify(body) });
      else await apiFetch("/api/v1/rubrics", { method: "POST", body: JSON.stringify(body) });
      setDraft(null); setNotice(draft.id ? "Đã cập nhật rubric." : "Đã tạo rubric."); await loadRubrics();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setSaving(false); }
  }

  async function deleteRubric(rubric: Rubric) {
    if (!window.confirm(`Xóa rubric “${rubric.name}” và toàn bộ tiêu chí bên trong?`)) return;
    setError(""); setNotice("");
    try { await apiFetch(`/api/v1/rubrics/${rubric.id}`, { method: "DELETE" }); setNotice("Đã xóa rubric."); await loadRubrics(); }
    catch (cause) { setError(errorMessage(cause)); }
  }

  async function duplicateRubric(rubric: Rubric) {
    setError(""); setNotice(""); setSaving(true);
    const body = {
      name: `${rubric.name.slice(0, 140)} (Bản sao)`,
      description: rubric.description,
      criteria: rubric.criteria.map((criterion) => ({
        ...criterion,
        id: makeId(),
        levels: criterion.levels.map((level) => ({ ...level, id: makeId() })),
      })),
    };
    try {
      await apiFetch("/api/v1/rubrics", { method: "POST", body: JSON.stringify(body) });
      setNotice(`Đã tạo bản sao của “${rubric.name}”.`);
      await loadRubrics();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setSaving(false); }
  }

  function toggleRubric(rubric: Rubric) {
    const firstCriterionId = rubric.criteria[0]?.id;
    setExpandedRubricIds((current) => {
      const next = new Set(current);
      if (next.has(rubric.id)) next.delete(rubric.id);
      else next.add(rubric.id);
      return next;
    });
    setSelectedCriterionByRubric((current) => current[rubric.id] || !firstCriterionId
      ? current
      : { ...current, [rubric.id]: firstCriterionId });
  }

  function setCriterionWeight(rubric: Rubric, criterionIndex: number, requestedWeight: number) {
    const savedWeights = weightsFromCriteria(rubric.criteria);
    const currentWeights = weightDrafts[rubric.id] ?? savedWeights;
    const nextWeights = redistributeWeight(currentWeights, criterionIndex, Math.round((Number(requestedWeight) || 0) * 10));
    setWeightDrafts((current) => {
      const next = { ...current };
      if (sameWeights(nextWeights, savedWeights)) delete next[rubric.id];
      else next[rubric.id] = nextWeights;
      return next;
    });
  }

  function equalizeCriterionWeights(rubric: Rubric) {
    const equalWeights = equalWeightsTenths(rubric.criteria.length);
    const savedWeights = weightsFromCriteria(rubric.criteria);
    setWeightDrafts((current) => {
      const next = { ...current };
      if (sameWeights(equalWeights, savedWeights)) delete next[rubric.id];
      else next[rubric.id] = equalWeights;
      return next;
    });
  }

  async function saveCriterionWeights(rubric: Rubric, weights: number[]) {
    setSaving(true); setError(""); setNotice("");
    const criteria = criteriaWithWeights(rubric.criteria, weights);
    try {
      await apiFetch(`/api/v1/rubrics/${rubric.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: rubric.name, description: rubric.description, criteria }),
      });
      setWeightDrafts((current) => { const next = { ...current }; delete next[rubric.id]; return next; });
      setNotice(`Đã lưu tỷ trọng của “${rubric.name}”.`);
      await loadRubrics();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setSaving(false); }
  }

  function updateCriterion(index: number, patch: Partial<RubricCriterion>) {
    setDraft((current) => current ? { ...current, criteria: current.criteria.map((criterion, row) => row === index ? { ...criterion, ...patch } : criterion) } : current);
  }

  function updateLevel(criterionIndex: number, levelIndex: number, patch: Partial<RubricLevel>) {
    setDraft((current) => current ? { ...current, criteria: current.criteria.map((criterion, row) => row === criterionIndex ? { ...criterion, levels: criterion.levels.map((level, index) => index === levelIndex ? { ...level, ...patch } : level) } : criterion) } : current);
  }

  function addCriterion() {
    if (!draft) return;
    const remaining = Math.max(0, MAX_RUBRIC_POINTS - totalRubricPoints(draft.criteria));
    if (remaining < 0.01) return;
    const criterion = newCriterion();
    criterion.maxPoints = Math.min(1, remaining);
    criterion.levels[1].points = criterion.maxPoints;
    setDraft({ ...draft, criteria: [...draft.criteria, criterion] });
  }

  return <div className={`content-wrap ${styles.page}`}>
    <header className={styles.header}>
      <div><div className={styles.breadcrumb}>Quản trị hệ thống <span>/</span> Đánh giá</div><h1>Rubric chấm bài</h1><p>Quản lý tiêu chí và thang điểm đánh giá dùng trong các câu hỏi.</p></div>
      {canManage && <button type="button" className="primary-button" onClick={() => editRubric()}><Plus size={15} />Tạo rubric</button>}
    </header>

    <section className={styles.libraryContext} aria-label="Phạm vi thư viện rubric">
      <BookOpenCheck size={17} />
      <div><b>Thư viện rubric dùng chung</b><span>Tiêu chí có thể tái sử dụng trong câu hỏi thuộc mọi môn học.</span></div>
      <span className={styles.libraryTotal}>{rubrics.length} rubric dùng chung</span>
    </section>

    {error && !draft && <div className={styles.error} role="alert"><CircleAlert size={16} /><span>{error}</span><button type="button" onClick={() => void loadRubrics()}>Thử lại</button></div>}
    {notice && <div className={styles.notice} role="status">{notice}</div>}

    <section className={styles.panel}>
      <div className={styles.panelHead}><div><h2>Danh sách rubric</h2><p>Thông tin và tiêu chí chấm hiện có trong thư viện.</p></div></div>
      {loadingRubrics ? <div className={styles.state}><LoaderCircle className="spin" size={19} />Đang tải rubric…</div> : rubrics.length === 0 ? <div className={styles.state}><ClipboardCheck size={25} /><b>Chưa có rubric</b><span>{canManage ? "Tạo rubric dùng chung đầu tiên để giảng viên có thể gắn vào câu hỏi." : "Quản trị viên chưa tạo rubric dùng chung."}</span>{canManage && <button type="button" className="primary-button" onClick={() => editRubric()}><Plus size={14} />Tạo rubric</button>}</div> : (
        <table className={styles.rubricTable} aria-label="Danh sách rubric">
          <thead><tr className={styles.tableHead}><th scope="col">Rubric</th><th scope="col">Tiêu chí</th><th scope="col">Tổng điểm</th><th scope="col">Cập nhật</th><th scope="col">Phạm vi</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>{rubrics.map((rubric) => {
            const weights = weightDrafts[rubric.id] ?? weightsFromCriteria(rubric.criteria);
            const visibleCriteria = weightDrafts[rubric.id] ? criteriaWithWeights(rubric.criteria, weights) : rubric.criteria;
            const selectedCriterion = visibleCriteria.find((criterion) => criterion.id === selectedCriterionByRubric[rubric.id]) ?? visibleCriteria[0];
            const weightsChanged = Boolean(weightDrafts[rubric.id]) && !sameWeights(weights, weightsFromCriteria(rubric.criteria));
            return <Fragment key={rubric.id}>
            <tr className={`${styles.rubricSummary} ${expandedRubricIds.has(rubric.id) ? styles.rubricSummaryExpanded : ""}`}>
              <td className={styles.rubricIdentity}><button type="button" className={styles.rubricNameButton} aria-expanded={expandedRubricIds.has(rubric.id)} onClick={() => toggleRubric(rubric)}><ChevronDown size={15} /><span>{rubric.name}</span></button><p>{rubric.description || "Chưa có mô tả về phạm vi đánh giá."}</p></td>
              <td className={styles.summaryValue} data-label="Tiêu chí">{rubric.criteria.length}</td>
              <td className={styles.summaryValue} data-label="Tổng điểm">{totalRubricPoints(rubric.criteria)} điểm</td>
              <td className={styles.updatedAt} data-label="Cập nhật"><time dateTime={rubric.updatedAt}>{new Date(rubric.updatedAt).toLocaleDateString("vi-VN")}</time></td>
              <td className={styles.sharedStatus}>Dùng chung</td>
              <td><div className={styles.actions} aria-label={`Thao tác rubric ${rubric.name}`}>
                {canManage && <><button type="button" className={styles.actionButton} onClick={() => editRubric(rubric)} aria-label={`Sửa ${rubric.name}`} title="Sửa"><Pencil size={15} /></button>
                <button type="button" className={styles.actionButton} onClick={() => void duplicateRubric(rubric)} disabled={saving} aria-label={`Nhân bản ${rubric.name}`} title="Nhân bản"><Copy size={15} /></button>
                <button type="button" className={`${styles.actionButton} ${styles.deleteAction}`} onClick={() => void deleteRubric(rubric)} aria-label={`Xóa ${rubric.name}`} title="Xóa"><Trash2 size={15} /></button></>}
              </div></td>
            </tr>
            {expandedRubricIds.has(rubric.id) && <tr className={styles.detailRow}><td colSpan={6}><div className={styles.detailPanel}>
              <nav className={styles.criteriaNav} aria-label={`Tiêu chí trong ${rubric.name}`}>
                <header className={styles.criteriaNavHeader}><div><h3>Tiêu chí đánh giá</h3><p>{rubric.criteria.length} tiêu chí · {totalRubricPoints(rubric.criteria)} điểm</p></div></header>
                <div className={styles.criteriaNavList}>
                  {visibleCriteria.map((criterion, index) => {
                    const selected = selectedCriterion?.id === criterion.id;
                    const color = WEIGHT_COLORS[index % WEIGHT_COLORS.length];
                    return <div className={styles.criteriaNavRow} key={criterion.id}>
                      <button type="button" className={`${styles.criteriaNavItem} ${selected ? styles.criteriaNavItemSelected : ""}`} aria-pressed={selected} aria-controls={`rubric-${rubric.id}-criterion-detail`} onClick={() => setSelectedCriterionByRubric((current) => ({ ...current, [rubric.id]: criterion.id }))}>
                        <span className={styles.detailCriterionNumber} style={{ color, backgroundColor: `${color}18` }}>{String(index + 1).padStart(2, "0")}</span>
                        <span className={styles.criteriaNavCopy}><b>{criterion.name}</b><small>{criterion.description}</small></span>
                      </button>
                      <label className={styles.criteriaWeightInput}>
                        <span className={styles.srOnly}>Tỷ trọng tiêu chí {criterion.name}</span>
                        <input type="number" min="0.1" max={100 - (visibleCriteria.length - 1) * 0.1} step="0.1" value={(weights[index] / 10).toFixed(1)} disabled={saving || !canManage || visibleCriteria.length <= 1} onChange={(event) => setCriterionWeight(rubric, index, Number(event.target.value))} />
                        <span className={styles.weightSuffix}>%</span>
                        <small>{criterion.maxPoints} điểm</small>
                      </label>
                    </div>;
                  })}
                </div>
                <div className={styles.weightSummary}>
                  <div className={styles.weightProgress} role="img" aria-label={`Phân bổ tỷ trọng: ${visibleCriteria.map((criterion, index) => `${criterion.name} ${(weights[index] / 10).toFixed(1)}%`).join(", ")}`}>
                    {visibleCriteria.map((criterion, index) => <span key={criterion.id} title={`${criterion.name}: ${(weights[index] / 10).toFixed(1)}%`} style={{ width: `${weights[index] / 10}%`, backgroundColor: WEIGHT_COLORS[index % WEIGHT_COLORS.length] }} />)}
                  </div>
                  <div className={styles.weightSummaryLine}><span>Tổng tỷ trọng</span><b>100%</b></div>
                  <div className={styles.weightActions}>
                    {canManage && <button type="button" className={styles.equalizeButton} onClick={() => equalizeCriterionWeights(rubric)} disabled={saving || rubric.criteria.length <= 1}>Chia đều tỷ trọng</button>}
                    {canManage && weightsChanged && <button type="button" className="primary-button" onClick={() => void saveCriterionWeights(rubric, weights)} disabled={saving}>{saving ? "Đang lưu…" : "Lưu phân bổ"}</button>}
                  </div>
                </div>
              </nav>
              {selectedCriterion ? <section className={styles.detailContent} id={`rubric-${rubric.id}-criterion-detail`} aria-labelledby={`rubric-${rubric.id}-criterion-title`}>
                <header className={styles.detailContentHead}>
                  <span className={styles.detailCriterionNumber}>{String(rubric.criteria.indexOf(selectedCriterion) + 1).padStart(2, "0")}</span>
                  <div className={styles.detailContentIntro}><h3 id={`rubric-${rubric.id}-criterion-title`}>{selectedCriterion.name}</h3><p>{selectedCriterion.description}</p></div>
                  <div className={styles.detailContentMeta}><span>Tối đa <b>{selectedCriterion.maxPoints}</b> điểm</span><span>{selectedCriterion.levels.length} mức</span></div>
                </header>
                <div className={styles.matrixFrame}>
                  <table className={styles.matrix} aria-label={`Mức đánh giá cho ${selectedCriterion.name}`}><thead><tr><th scope="col">Mức đánh giá</th><th scope="col">Mô tả biểu hiện</th><th scope="col">Điểm</th></tr></thead><tbody>{selectedCriterion.levels.slice().sort((a, b) => b.points - a.points).map((level) => <tr key={level.id}><th scope="row">{level.label}</th><td>{level.description || "Chưa có mô tả."}</td><td><span>{level.points}</span></td></tr>)}</tbody></table>
                </div>
              </section> : <div className={styles.detailEmpty}>Rubric này chưa có tiêu chí đánh giá.</div>}
            </div></td></tr>}
          </Fragment>})}</tbody>
        </table>
      )}
    </section>

    {draft && createPortal(<div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDraft(null); }}>
      <section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="rubric-editor-title">
        <header className={styles.editorHead}><div><span>RUBRIC · DÙNG CHUNG</span><h2 id="rubric-editor-title">{draft.id ? "Chỉnh sửa rubric" : "Tạo rubric mới"}</h2><p>Rubric này có thể được dùng cho câu hỏi thuộc mọi môn học.</p></div><button type="button" className="icon-button" onClick={() => setDraft(null)} disabled={saving} aria-label="Đóng"><X size={18} /></button></header>
        {error && <div className={styles.editorError} role="alert">{error}</div>}
        <form className={styles.form} onSubmit={(event) => void saveRubric(event)}>
          <div className={styles.rubricFields}><label>Tên rubric<input required maxLength={150} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ví dụ: Speaking – đánh giá tổng quát" /></label><label>Mô tả<textarea maxLength={2000} rows={2} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Mục đích và phạm vi áp dụng" /></label></div>
          <div className={styles.criteriaHeading}><div><h3>Tiêu chí đánh giá</h3><p>Tổng điểm tối đa: <b>{totalRubricPoints(draft.criteria)} / {MAX_RUBRIC_POINTS}</b></p></div><button type="button" className="secondary-button" onClick={addCriterion} disabled={totalRubricPoints(draft.criteria) >= MAX_RUBRIC_POINTS}><Plus size={14} />Thêm tiêu chí</button></div>
          <div className={styles.criteriaList}>{draft.criteria.map((criterion, criterionIndex) => <article className={styles.criterion} key={criterion.id}>
            <div className={styles.criterionHead}><span className={styles.criterionNumber}>{String(criterionIndex + 1).padStart(2, "0")}</span><b>Tiêu chí {criterionIndex + 1}</b><button type="button" className={styles.deleteButton} onClick={() => setDraft({ ...draft, criteria: draft.criteria.filter((_, index) => index !== criterionIndex) })} aria-label={`Xóa tiêu chí ${criterionIndex + 1}`} title="Xóa tiêu chí"><Trash2 size={14} /></button></div>
            <div className={styles.criterionFields}><label>Tên tiêu chí<input required maxLength={120} value={criterion.name} onChange={(event) => updateCriterion(criterionIndex, { name: event.target.value })} placeholder="Ví dụ: Độ trôi chảy" /></label><label>Điểm tối đa<input required type="number" min="0.01" max={Math.max(0.01, MAX_RUBRIC_POINTS - draft.criteria.reduce((sum, item, index) => sum + (index === criterionIndex ? 0 : Number(item.maxPoints || 0)), 0))} step="0.01" value={criterion.maxPoints} onChange={(event) => updateCriterion(criterionIndex, { maxPoints: Number(event.target.value) })} /></label><label className={styles.wide}>Mô tả<textarea rows={2} maxLength={1000} value={criterion.description} onChange={(event) => updateCriterion(criterionIndex, { description: event.target.value })} placeholder="Nội dung được đánh giá theo tiêu chí này" /></label></div>
            <div className={styles.levelHeading}><b>Các mức điểm</b><button type="button" className={styles.textButton} onClick={() => updateCriterion(criterionIndex, { levels: [...criterion.levels, newLevel(criterion.maxPoints, "Mức mới")] })} disabled={criterion.levels.length >= 10}><Plus size={13} />Thêm mức</button></div>
            <div className={styles.levelList}>{criterion.levels.map((level, levelIndex) => <div className={styles.levelRow} key={level.id}>
              <label>Điểm<input type="number" min="0" max={criterion.maxPoints} step="0.01" value={level.points} onChange={(event) => updateLevel(criterionIndex, levelIndex, { points: Number(event.target.value) })} /></label>
              <label>Mức đánh giá<input required maxLength={80} value={level.label} onChange={(event) => updateLevel(criterionIndex, levelIndex, { label: event.target.value })} placeholder="Ví dụ: Tốt" /></label>
              <label>Mô tả<input required maxLength={1000} value={level.description} onChange={(event) => updateLevel(criterionIndex, levelIndex, { description: event.target.value })} placeholder="Dấu hiệu quan sát được ở mức này" /></label>
              <button type="button" className={styles.deleteButton} disabled={criterion.levels.length <= 2} onClick={() => updateCriterion(criterionIndex, { levels: criterion.levels.filter((_, index) => index !== levelIndex) })} aria-label={`Xóa mức ${level.label}`} title="Xóa mức"><X size={14} /></button>
            </div>)}</div>
          </article>)}</div>
          {!draft.criteria.length && <div className={styles.noCriteria}>Thêm ít nhất một tiêu chí để lưu rubric.</div>}
          <footer className={styles.formFooter}><span>{draft.criteria.length} tiêu chí · {totalRubricPoints(draft.criteria)} / {MAX_RUBRIC_POINTS} điểm</span><button type="button" className="secondary-button" onClick={() => setDraft(null)} disabled={saving}>Hủy</button><button type="submit" className="primary-button" disabled={saving || !draft.criteria.length || totalRubricPoints(draft.criteria) > MAX_RUBRIC_POINTS + 0.000000001}>{saving ? <><LoaderCircle className="spin" size={14} />Đang lưu</> : "Lưu rubric"}</button></footer>
        </form>
      </section>
    </div>, document.body)}
  </div>;
}

export default function RubricsPage() {
  return <WorkspacePageFrame active="rubrics" title="Rubric chấm bài" scope="system" requireAdmin allowManager>{(account) => <RubricsContent role={account.role} />}</WorkspacePageFrame>;
}
