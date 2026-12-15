"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Archive, AudioLines, BookOpenCheck, Check, ChevronLeft, ChevronRight, CircleHelp, Copy, Ellipsis, Eye, FileQuestion, Image as ImageIcon, LoaderCircle, Plus, Search, Settings2, Tags, Trash2, Users, X } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import QuestionFormatBuilder, { type QuestionFormatSavePayload } from "@/components/question-formats/QuestionFormatBuilder";
import { ApiError, apiFetch } from "@/lib/api";
import { COMPONENT_LABELS, QUESTION_CODE_PATTERN, QUESTION_SKILLS, SKILL_LABELS, normalizeQuestionCode, type QuestionFormat, type QuestionFormatGroup, type QuestionFormatManagementResponse, type QuestionSkill } from "@/lib/question-formats";
import { useSubjectWorkspace } from "@/lib/subject-workspace";

const PAGE_SIZE = 12;
type GroupDraft = { id?: number; label: string; code: string };
type Confirmation = { title: string; description: string; confirmLabel: string; disabled: boolean; action: () => Promise<void> };
type QuestionFormatUsageRow = { id: number; itemNo: number; promptText: string; questionFormatVersion: number | null; sectionCode: string; sectionTitle: string; formNo: number; formTitle: string };
const responseModeLabel = (mode: QuestionFormat["responseMode"]) => mode === "SPEAK_ALOUD" ? "Nói" : "Viết";
const gradingLabel = (format: QuestionFormat) => format.gradingConfig?.mode === "AUTO" ? "Tự động" : format.gradingConfig?.mode === "HYBRID" ? "Kết hợp" : "Thủ công";
const statusLabel = (status: QuestionFormat["status"]) => status === "ACTIVE" ? "Hoạt động" : status === "DRAFT" ? "Bản nháp" : "Đã ngừng";
const formatDate = (date: string) => new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(date));
const errorMessage = (error: unknown) => error instanceof ApiError || error instanceof Error ? error.message : "Không tải được danh mục dạng câu hỏi.";
const inferPrimarySkill = (groupCode: string, formatCode: string, responseMode: QuestionFormat["responseMode"]): QuestionSkill => {
  if (groupCode === "LISTENING" || ["LISTENING_COMPREHENSION", "AUDIO_SHORT_ANSWER", "MATCHING_SPEAKERS", "LISTEN_AND_REPEAT"].includes(formatCode)) return "LISTENING";
  if (groupCode.startsWith("SPEAKING_") || formatCode.includes("SPEAKING") || ["INTERVIEW_RESPONSE", "LONG_TURN", "PICTURE_DESCRIPTION", "FOLLOW_UP", "ROLE_PLAY", "PAIRED_DISCUSSION", "INTERACTIVE_INTERVIEW"].includes(formatCode)) return "SPEAKING";
  if (groupCode === "WRITTEN_RESPONSE" || groupCode === "ORDERING" || formatCode.includes("WRITING") || ["EMAIL", "ESSAY", "SUMMARY", "PARAGRAPH_WRITING", "ESSAY_WRITING", "SENTENCE_TRANSFORMATION"].includes(formatCode)) return "WRITING";
  if (groupCode === "INTEGRATED") return responseMode === "SPEAK_ALOUD" ? "SPEAKING" : "WRITING";
  return "READING";
};

function IconButton({ label, children, onClick, disabled }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button className="qf-icon-button" type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}>{children}</button>;
}

export default function QuestionFormatsPage() {
  const { current } = useSubjectWorkspace();
  const drawerPortalTarget = typeof document === "undefined" ? null : document.body;
  const [catalog, setCatalog] = useState<QuestionFormatManagementResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  const [groupCode, setGroupCode] = useState<string | null>(null);
  const [skill, setSkill] = useState<QuestionSkill | "">("");
  const [status, setStatus] = useState<QuestionFormat["status"] | "">("");
  const [sort, setSort] = useState<"name" | "createdAt" | "usage">("name");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<QuestionFormat | null>(null);
  const [builderInitial, setBuilderInitial] = useState<QuestionFormat | null | undefined>(undefined);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [defaultGroupId, setDefaultGroupId] = useState<number | null>(null);
  const [groupDraft, setGroupDraft] = useState<GroupDraft | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [menuFormatId, setMenuFormatId] = useState<number | null>(null);
  const [usageFormatId, setUsageFormatId] = useState<number | null>(null);
  const [usageQuestions, setUsageQuestions] = useState<QuestionFormatUsageRow[]>([]);
  const [usageTotal, setUsageTotal] = useState(0);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState("");

  const load = useCallback(async (showLoading = true) => {
    if (!current) { setCatalog(null); return; }
    if (showLoading) setLoading(true);
    setError("");
    try {
      const source = await apiFetch<Array<QuestionFormatGroup & { formats: Array<Partial<QuestionFormat> & Pick<QuestionFormat, "id" | "subjectId" | "groupId" | "code" | "label" | "responseMode" | "isActive">> }>>(`/api/v1/question-formats?subjectId=${current.id}`);
      const groups = source.map((group) => ({ ...group, formats: group.formats.map((format) => ({
        ...format,
        description: format.description ?? null,
        applicableSkills: Array.from(new Set([format.primarySkill ?? format.applicableSkills?.find((entry): entry is QuestionSkill => QUESTION_SKILLS.includes(entry as QuestionSkill)) ?? inferPrimarySkill(group.code, format.code, format.responseMode), ...(format.applicableSkills ?? []).filter((entry): entry is QuestionSkill => QUESTION_SKILLS.includes(entry as QuestionSkill))])),
        primarySkill: format.primarySkill ?? format.applicableSkills?.find((entry): entry is QuestionSkill => QUESTION_SKILLS.includes(entry as QuestionSkill)) ?? inferPrimarySkill(group.code, format.code, format.responseMode),
        componentSchema: format.componentSchema ?? [],
        mediaConfig: format.mediaConfig ?? { image: { enabled: format.requiresImage, required: format.requiresImage }, audio: { enabled: format.requiresAudio, required: format.requiresAudio, replayLimit: null, timeLimitSeconds: null }, recordingRequired: false },
        gradingConfig: format.gradingConfig ?? { mode: "MANUAL", automaticMethod: null, caseSensitive: false, partialCredit: false, rubric: [] },
        validationSchema: format.validationSchema ?? { version: 1, requiredComponentIds: [], components: [] },
        version: format.version ?? 1,
        status: format.status ?? (format.isActive ? "ACTIVE" : "INACTIVE"),
        isActive: format.status ? format.status === "ACTIVE" : format.isActive,
        createdAt: format.createdAt ?? new Date(0).toISOString(),
        updatedAt: format.updatedAt ?? new Date(0).toISOString(),
        usageCount: format.usageCount ?? 0,
      } as QuestionFormat)) }));
      const filtered = groups.flatMap((group) => group.formats.map((format) => ({ ...format, group: { id: group.id, code: group.code, label: group.label } })))
        .filter((format) => !groupCode || format.group.code === groupCode)
        .filter((format) => !skill || format.applicableSkills.includes(skill))
        .filter((format) => !status || format.status === status)
        .filter((format) => !search.trim() || `${format.label} ${format.code}`.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")))
        .sort((a, b) => sort === "createdAt" ? b.createdAt.localeCompare(a.createdAt) : sort === "usage" ? b.usageCount - a.usageCount : a.label.localeCompare(b.label, "vi"));
      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const currentPage = Math.min(page, totalPages);
      const items = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
      setCatalog({
        groups: groups.map((group) => ({ ...group, totalCount: group.formats.length, activeCount: group.formats.filter((format) => format.status === "ACTIVE").length })),
        items,
        pagination: { page: currentPage, limit: PAGE_SIZE, total, totalPages },
        stats: { groupCount: groups.length, typeCount: groups.reduce((count, group) => count + group.formats.length, 0), activeCount: groups.reduce((count, group) => count + group.formats.filter((format) => format.status === "ACTIVE").length, 0), usedCount: groups.reduce((count, group) => count + group.formats.filter((format) => format.usageCount > 0).length, 0) },
      });
    } catch (cause) { setError(errorMessage(cause)); }
    finally { if (showLoading) setLoading(false); }
  }, [current, page, search, groupCode, skill, status, sort]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const visibleGroups = (catalog?.groups ?? []).filter((group) => `${group.label} ${group.code}`.toLocaleLowerCase("vi").includes(groupSearch.trim().toLocaleLowerCase("vi")) && (!skill || group.formats.some((format) => format.applicableSkills.includes(skill))));
  const selectedGroup = (catalog?.groups ?? []).find((group) => group.code === groupCode);
  const skillFormatCount = (target: QuestionSkill) => (catalog?.groups ?? []).reduce((count, group) => count + group.formats.filter((format) => format.applicableSkills.includes(target)).length, 0);
  const rows = catalog?.items ?? [];
  const pagination = catalog?.pagination ?? { page, limit: PAGE_SIZE, total: 0, totalPages: 1 };
  const stats = catalog?.stats ?? { groupCount: 0, typeCount: 0, activeCount: 0, usedCount: 0 };

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!current || !groupDraft) return;
    const form = new FormData(event.currentTarget);
    const code = normalizeQuestionCode(String(form.get("code") ?? ""));
    const label = String(form.get("label") ?? "").trim();
    if (!QUESTION_CODE_PATTERN.test(code) || code.length > 40) { setDialogError("Mã nhóm phải theo dạng CHU_VIET_HOA, tối đa 40 ký tự và duy nhất trong môn học."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      if (groupDraft.id) await apiFetch(`/api/v1/question-format-groups/${groupDraft.id}`, { method: "PATCH", body: JSON.stringify({ code, label }) });
      else await apiFetch("/api/v1/question-format-groups", { method: "POST", body: JSON.stringify({ subjectId: current.id, code, label, orderNo: catalog?.groups.length ?? 0 }) });
      setGroupDraft(null); setNotice(groupDraft.id ? "Đã cập nhật nhóm dạng câu hỏi." : "Đã tạo nhóm dạng câu hỏi."); await load(false);
    } catch (cause) { const message = errorMessage(cause); setError(message); setDialogError(message); }
    finally { setSaving(false); }
  }

  async function toggleUsage(format: QuestionFormat) {
    if (usageFormatId === format.id) { setUsageFormatId(null); return; }
    setUsageFormatId(format.id); setUsageQuestions([]); setUsageTotal(0); setUsageError(""); setUsageLoading(true);
    try {
      const result = await apiFetch<{ data: QuestionFormatUsageRow[]; total: number }>(`/api/v1/question-formats/${format.id}/questions`);
      setUsageQuestions(result.data); setUsageTotal(result.total);
    } catch (cause) { setUsageError(errorMessage(cause)); }
    finally { setUsageLoading(false); }
  }

  async function saveFormat(payload: QuestionFormatSavePayload) {
    if (!current) return;
    setSaving(true); setError(""); setNotice("");
    const body = {
      subjectId: current.id,
      groupId: payload.groupId,
      code: payload.code,
      label: payload.label,
      description: payload.description,
      responseMode: payload.responseMode,
      requiresImage: payload.requiresImage,
      requiresAudio: payload.requiresAudio,
      applicableSkills: payload.applicableSkills,
      primarySkill: payload.primarySkill,
      componentSchema: payload.componentSchema,
      mediaConfig: payload.mediaConfig,
      gradingConfig: payload.gradingConfig,
      validationSchema: payload.validationSchema,
      status: payload.status,
    };
    try {
      if (builderInitial?.id) await apiFetch(`/api/v1/question-formats/${builderInitial.id}`, { method: "PATCH", body: JSON.stringify(body) });
      else await apiFetch("/api/v1/question-formats", { method: "POST", body: JSON.stringify(body) });
      setBuilderInitial(undefined); setNotice(payload.status === "ACTIVE" ? "Đã xuất bản dạng câu hỏi." : "Đã lưu bản nháp."); setPage(1); await load(false);
    } catch (cause) { const message = errorMessage(cause); setError(message); setDialogError(message); }
    finally { setSaving(false); }
  }

  async function setFormatStatus(format: QuestionFormat, next: "ACTIVE" | "INACTIVE") {
    setSaving(true); setError(""); setNotice("");
    try { await apiFetch(`/api/v1/question-formats/${format.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) }); setNotice(next === "ACTIVE" ? "Đã bật dạng câu hỏi." : "Đã ngừng dạng câu hỏi."); setSelected(null); await load(false); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setSaving(false); }
  }

  async function setGroupStatus(group: QuestionFormatGroup, isActive: boolean) {
    setSaving(true); setError(""); setNotice("");
    try { await apiFetch(`/api/v1/question-format-groups/${group.id}`, { method: "PATCH", body: JSON.stringify({ isActive }) }); setNotice(isActive ? "Đã bật nhóm dạng câu hỏi." : "Đã ngừng nhóm dạng câu hỏi và các dạng con."); await load(false); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setSaving(false); }
  }

  async function deleteFormat(format: QuestionFormat) {
    await apiFetch(`/api/v1/question-formats/${format.id}`, { method: "DELETE" });
    setSelected(null); setNotice(`Đã xóa ${format.label}.`); await load(false);
  }

  async function deleteGroup(group: QuestionFormatGroup) {
    await apiFetch(`/api/v1/question-format-groups/${group.id}`, { method: "DELETE" });
    if (groupCode === group.code) setGroupCode(null);
    setNotice(`Đã xóa nhóm ${group.label}.`); await load(false);
  }

  function openClone(format: QuestionFormat) {
    setBuilderInitial({ ...format, id: 0, code: `${format.code}_COPY`, label: `${format.label} (bản sao)`, status: "DRAFT", isActive: false, version: 1 });
    setPreviewOnly(false);
    setSelected(null); setMenuFormatId(null);
  }

  function openNewFormat(targetGroupId = selectedGroup?.id ?? null) {
    setDefaultGroupId(targetGroupId ?? catalog?.groups.find((group) => group.isActive)?.id ?? null);
    setPreviewOnly(false);
    setBuilderInitial(null);
  }

  function openPreview(format: QuestionFormat) {
    setBuilderInitial({ ...format });
    setPreviewOnly(true);
    setSelected(null);
  }

  function askDeleteFormat(format: QuestionFormat) {
    setConfirmation({ title: "Xóa dạng câu hỏi?", description: format.usageCount ? `Dạng này đang được dùng trong ${format.usageCount} câu hỏi. Hãy ngừng sử dụng thay vì xóa để giữ nguyên dữ liệu.` : `“${format.label}” chưa được dùng trong câu hỏi nào và có thể xóa vĩnh viễn.`, confirmLabel: "Xóa dạng", disabled: format.usageCount > 0, action: () => deleteFormat(format) });
  }

  function askDeleteGroup(group: QuestionFormatGroup) {
    setConfirmation({ title: "Xóa nhóm dạng câu hỏi?", description: group.totalCount ? `Nhóm đang có ${group.totalCount} dạng câu hỏi. Hãy chuyển hoặc xóa các dạng trước khi xóa nhóm.` : `“${group.label}” chưa có dạng con và có thể xóa vĩnh viễn.`, confirmLabel: "Xóa nhóm", disabled: group.totalCount > 0, action: () => deleteGroup(group) });
  }

  return <WorkspacePageFrame active="question-formats" title="Quản lý dạng câu hỏi">
    {() => <div className="content-wrap qf-management-page">
      <header className="qfm-page-header">
        <div><span className="qfm-kicker"><Tags size={14} /> DANH MỤC CÂU HỎI</span><h1>Quản lý dạng câu hỏi</h1><p>Quản lý nhóm, định nghĩa và cấu hình các dạng câu hỏi trong kho đề.</p></div>
        <div className="qfm-header-actions"><button type="button" className="secondary-button" onClick={() => setGroupDraft({ label: "", code: "" })}><Plus size={16} />Tạo nhóm</button><button type="button" className="primary-button" disabled={!catalog?.groups.some((group) => group.isActive)} onClick={() => openNewFormat()}><Plus size={16} />Tạo dạng câu hỏi</button></div>
      </header>

      {error && <div className="qfm-alert qfm-alert-error" role="alert"><CircleHelp size={17} /><span>{error}</span><button type="button" onClick={() => void load()} aria-label="Thử tải lại"><LoaderCircle size={15} />Thử lại</button></div>}
      {notice && <div className="qfm-alert qfm-alert-success" role="status"><Check size={17} /><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={15} /></button></div>}

      {!current ? <section className="qfm-state"><Tags size={24} /><h2>Chưa chọn môn học</h2><p>Chọn không gian môn học ở thanh bên để quản lý danh mục tương ứng.</p></section> : <>
        <section className="qfm-stats" aria-label="Thống kê danh mục">
          <article><span className="qfm-stat-icon"><Tags size={17} /></span><div><small>Nhóm dạng câu hỏi</small><b>{stats.groupCount}</b></div></article>
          <article><span className="qfm-stat-icon"><FileQuestion size={17} /></span><div><small>Tổng dạng câu hỏi</small><b>{stats.typeCount}</b></div></article>
          <article><span className="qfm-stat-icon is-green"><Check size={17} /></span><div><small>Đang hoạt động</small><b>{stats.activeCount}</b></div></article>
          <article><span className="qfm-stat-icon is-blue"><BookOpenCheck size={17} /></span><div><small>Đang dùng trong kho</small><b>{stats.usedCount}</b></div></article>
        </section>

        <section className="qfm-workspace">
          <section className="qfm-taxonomy">
            <header className="qfm-taxonomy-header"><div><h2>Kỹ năng &amp; nhóm dạng</h2><span>{catalog?.groups.length ?? stats.groupCount} nhóm</span></div><label className="qfm-category-search"><Search size={15} /><input value={groupSearch} onChange={(event) => setGroupSearch(event.target.value)} placeholder="Tìm nhóm…" /></label><button type="button" className="secondary-button" onClick={() => setGroupDraft({ label: "", code: "" })}><Plus size={15} />Tạo nhóm</button></header>
            <nav className="qfm-skill-list" aria-label="Lọc theo kỹ năng">
              <button key="all-skills" type="button" className={`qfm-skill-item${skill === "" ? " is-selected" : ""}`} onClick={() => { setSkill(""); setGroupCode(null); setPage(1); }}><span>Tất cả kỹ năng</span><b>{stats.typeCount}</b></button>
              {QUESTION_SKILLS.map((entry) => <button key={entry} type="button" className={`qfm-skill-item${skill === entry ? " is-selected" : ""}`} onClick={() => { setSkill(entry); setGroupCode(null); setPage(1); }}><span>{SKILL_LABELS[entry]}</span><b>{skillFormatCount(entry)}</b></button>)}
            </nav>
            <nav className="qfm-category-list" aria-label="Lọc theo nhóm dạng">
              <button key="all-groups" type="button" aria-pressed={groupCode === null} className={`qfm-category-item${groupCode === null ? " is-selected" : ""}`} onClick={() => { setGroupCode(null); setPage(1); }}><span className="qfm-category-symbol"><Tags size={15} /></span><span><b>Tất cả nhóm dạng</b><small>{skill ? `${skillFormatCount(skill)} dạng thuộc kỹ năng` : `${stats.typeCount} dạng câu hỏi`}</small></span><span className="qfm-category-count">{skill ? skillFormatCount(skill) : stats.typeCount}</span></button>
              {visibleGroups.map((group) => <div className={`qfm-category-row${groupCode === group.code ? " is-selected" : ""}`} key={`${group.subjectId}-${group.code}`}>
                <button type="button" aria-pressed={groupCode === group.code} className="qfm-category-item" onClick={() => { setGroupCode(group.code); setPage(1); }}><span className="qfm-category-symbol"><Tags size={15} /></span><span><b>{group.label}</b><small>{group.code} · {group.activeCount}/{group.totalCount} hoạt động{group.isActive ? "" : " · Đã ngừng"}</small></span><span className="qfm-category-count">{group.totalCount}</span></button><IconButton label={`Thêm dạng cho nhóm ${group.label}`} onClick={() => openNewFormat(group.id)} disabled={!group.isActive}><Plus size={15} /></IconButton>
                <details className="qfm-category-menu"><summary aria-label={`Thao tác nhóm ${group.label}`}><Ellipsis size={17} /></summary><div><button type="button" onClick={() => setGroupDraft({ id: group.id, label: group.label, code: group.code })}><Settings2 size={14} />Chỉnh sửa nhóm</button><button type="button" onClick={() => void setGroupStatus(group, !group.isActive)}><Archive size={14} />{group.isActive ? "Ngừng nhóm" : "Kích hoạt nhóm"}</button><button type="button" className="is-danger" onClick={() => askDeleteGroup(group)}><Trash2 size={14} />Xóa nhóm</button></div></details>
              </div>)}
              {!visibleGroups.length && <p key="empty-groups" className="qfm-empty-inline">Không tìm thấy nhóm phù hợp.</p>}
            </nav>
          </section>

          <section className="qfm-types-panel">
            <header className="qfm-types-header"><div><h2>Dạng câu hỏi</h2><p>{selectedGroup ? `Đang lọc theo ${selectedGroup.label}` : "Tìm kiếm và cấu hình danh mục theo môn học"}</p></div><button type="button" className="primary-button" disabled={!catalog?.groups.some((group) => group.isActive)} onClick={() => openNewFormat()}><Plus size={15} />Tạo dạng</button></header>
            <div className="qfm-filters">
              <label className="qfm-search"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm theo tên hoặc mã…" /></label>
              <label className="qfm-select"><select aria-label="Lọc theo trạng thái" value={status} onChange={(event) => { setStatus(event.target.value as QuestionFormat["status"] | ""); setPage(1); }}><option value="">Mọi trạng thái</option><option value="ACTIVE">Hoạt động</option><option value="DRAFT">Bản nháp</option><option value="INACTIVE">Đã ngừng</option></select></label>
              <label className="qfm-select"><select aria-label="Sắp xếp dạng câu hỏi" value={sort} onChange={(event) => { setSort(event.target.value as typeof sort); setPage(1); }}><option value="name">Tên A–Z</option><option value="createdAt">Mới tạo</option><option value="usage">Lượt sử dụng</option></select></label>
            </div>
            <div className="qfm-table-wrap">
              <table className="qfm-table"><thead><tr><th scope="col">Tên dạng câu hỏi</th><th scope="col">Mã</th><th scope="col">Nhóm dạng</th><th scope="col">Kỹ năng</th><th scope="col">Trả lời</th><th scope="col">Chấm điểm</th><th scope="col">Trạng thái</th><th scope="col"><span className="sr-only">Thao tác</span></th></tr></thead>
                <tbody>{loading ? <tr key="loading-row"><td colSpan={8}><div className="qfm-table-state"><LoaderCircle className="qfm-spin" size={20} />Đang tải danh mục…</div></td></tr> : rows.map((format) => <tr key={`${format.subjectId}-${format.groupId}-${format.code}-${format.id}`}>
                  <td><button type="button" className="qfm-format-name" onClick={() => setSelected(format)}><b>{format.label}</b>{format.description && <small>{format.description}</small>}</button></td>
                  <td><code className="qfm-code">{format.code}</code></td>
                  <td><span className="qfm-group-pill">{format.group.label}</span></td>
                  <td><div className="qfm-skill-tags"><span className="qfm-skill-primary" title="Kỹ năng chính">{SKILL_LABELS[format.primarySkill]}</span>{format.applicableSkills.filter((entry) => entry !== format.primarySkill).length > 0 && <span className="qfm-skill-more" title={`Kỹ năng phụ: ${format.applicableSkills.filter((entry) => entry !== format.primarySkill).map((entry) => SKILL_LABELS[entry]).join(", ")}`}>+{format.applicableSkills.filter((entry) => entry !== format.primarySkill).length}</span>}</div></td>
                  <td><span className={`qfm-mode${format.responseMode === "SPEAK_ALOUD" ? " is-speaking" : ""}`}>{responseModeLabel(format.responseMode)}</span></td>
                  <td><span className="qfm-grading">{gradingLabel(format)}</span></td>
                  <td><span className={`qfm-status is-${format.status.toLowerCase()}`}><i />{statusLabel(format.status)}</span></td>
                  <td><div className="qfm-row-actions"><IconButton label="Xem chi tiết" onClick={() => setSelected(format)}><Eye size={16} /></IconButton><details className="qfm-action-menu" onToggle={(event) => { if ((event.currentTarget as HTMLDetailsElement).open) setMenuFormatId(format.id); else if (menuFormatId === format.id) setMenuFormatId(null); }}><summary aria-label={`Thao tác với ${format.label}`}><Ellipsis size={17} /></summary>{menuFormatId === format.id && <div>
                    <button type="button" onClick={() => { setSelected(format); setMenuFormatId(null); }}><Settings2 size={14} />Chi tiết & chỉnh sửa</button>
                    <button type="button" onClick={() => openClone(format)}><Copy size={14} />Nhân bản thành bản nháp</button>
                    <button type="button" onClick={() => void setFormatStatus(format, format.status === "ACTIVE" ? "INACTIVE" : "ACTIVE")}><Archive size={14} />{format.status === "ACTIVE" ? "Ngừng sử dụng" : "Kích hoạt"}</button>
                    <button type="button" className="is-danger" onClick={() => { setMenuFormatId(null); askDeleteFormat(format); }} disabled={format.usageCount > 0}><Trash2 size={14} />Xóa dạng</button>
                  </div>}</details></div></td>
                </tr>)}
                {!loading && rows.length === 0 && <tr key="empty-row"><td colSpan={8}><div className="qfm-table-state"><FileQuestion size={23} /><b>{search || skill || status || groupCode ? "Không tìm thấy dạng câu hỏi" : "Danh mục đang trống"}</b><span>{search || skill || status || groupCode ? "Thử thay đổi từ khóa hoặc bộ lọc." : "Tạo nhóm và dạng câu hỏi đầu tiên cho môn học này."}</span>{!search && !skill && !status && <button type="button" className="secondary-button" onClick={() => openNewFormat()} disabled={!catalog?.groups.some((group) => group.isActive)}><Plus size={15} />Tạo dạng câu hỏi</button>}</div></td></tr>}
                </tbody>
              </table>
            </div>
            <footer className="qfm-pagination"><span>Hiển thị <b>{rows.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, pagination.total)}</b> trên <b>{pagination.total}</b> dạng</span><div><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || loading} aria-label="Trang trước"><ChevronLeft size={17} /></button><span>Trang <b>{pagination.page}</b> / {Math.max(1, pagination.totalPages)}</span><button type="button" onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} disabled={page >= pagination.totalPages || loading} aria-label="Trang sau"><ChevronRight size={17} /></button></div></footer>
          </section>
        </section>
      </>}

      {builderInitial !== undefined && <QuestionFormatBuilder key={`${builderInitial?.id || "new"}-${previewOnly ? "preview" : "edit"}`} groups={catalog?.groups.filter((group) => group.isActive).map(({ id, code, label }) => ({ id, code, label })) ?? []} initial={builderInitial} defaultGroupId={defaultGroupId} defaultSkill={skill || undefined} saving={saving} saveError={dialogError} previewOnly={previewOnly} onCancel={() => { setBuilderInitial(undefined); setPreviewOnly(false); setDefaultGroupId(null); }} onSave={(payload) => void saveFormat(payload)} />}
      {groupDraft && <div className="qfm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setGroupDraft(null); }}><section className="qfm-dialog" role="dialog" aria-modal="true" aria-labelledby="qfm-group-title"><header><div><span>QUẢN LÝ DANH MỤC</span><h2 id="qfm-group-title">{groupDraft.id ? "Chỉnh sửa nhóm" : "Tạo nhóm dạng câu hỏi"}</h2></div><IconButton label="Đóng" onClick={() => setGroupDraft(null)}><X size={18} /></IconButton></header><form onSubmit={(event) => void saveGroup(event)}>{dialogError && <div className="qfm-alert qfm-alert-error" role="alert">{dialogError}</div>}<label>Tên nhóm<input name="label" required maxLength={120} defaultValue={groupDraft.label} placeholder="Ví dụ: Trắc nghiệm" autoFocus /></label><label>Mã nhóm<input name="code" required maxLength={40} defaultValue={groupDraft.code} onChange={(event) => { event.currentTarget.value = normalizeQuestionCode(event.currentTarget.value); }} pattern="[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*" title="Dùng chữ in hoa A–Z, số 0–9 và dấu gạch dưới giữa các cụm." placeholder="Ví dụ: OBJECTIVE" /><small>A–Z, 0–9, dạng CHU_VIET_HOA; mã duy nhất trong môn học.</small></label><footer><button type="button" className="secondary-button" onClick={() => setGroupDraft(null)}>Hủy</button><button type="submit" className="primary-button" disabled={saving}>{saving ? <LoaderCircle className="qfm-spin" size={15} /> : <Check size={15} />}{groupDraft.id ? "Lưu thay đổi" : "Tạo nhóm"}</button></footer></form></section></div>}
      {confirmation && <div className="qfm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmation(null); }}><section className="qfm-dialog qfm-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="qfm-confirm-title"><span className="qfm-confirm-icon"><Trash2 size={19} /></span><h2 id="qfm-confirm-title">{confirmation.title}</h2><p>{confirmation.description}</p>{dialogError && <div className="qfm-alert qfm-alert-error" role="alert">{dialogError}</div>}<footer><button type="button" className="secondary-button" onClick={() => setConfirmation(null)}>Hủy</button><button type="button" className="qfm-danger-button" disabled={saving || confirmation.disabled} onClick={async () => { setDialogError(""); setSaving(true); try { await confirmation.action(); setConfirmation(null); } catch (cause) { const message = errorMessage(cause); setError(message); setDialogError(message); } finally { setSaving(false); } }}>{confirmation.confirmLabel}</button></footer></section></div>}

      {selected && drawerPortalTarget && createPortal(<div className="qfm-drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><aside className="qfm-detail-drawer" role="dialog" aria-modal="true" aria-labelledby="qfm-detail-title"><header><div><span className={`qfm-status is-${selected.status.toLowerCase()}`}><i />{statusLabel(selected.status)}</span><button type="button" onClick={() => setSelected(null)} aria-label="Đóng chi tiết"><X size={18} /></button></div><h2 id="qfm-detail-title">{selected.label}</h2><code className="qfm-code">{selected.code}</code>{selected.description && <p>{selected.description}</p>}</header><div className="qfm-detail-content">
        <section className="qfm-detail-section"><h3>Thông tin</h3><dl><div><dt>Nhóm dạng</dt><dd>{catalog?.groups.find((group) => group.id === selected.groupId)?.label ?? "—"}</dd></div><div><dt>Kỹ năng chính</dt><dd>{SKILL_LABELS[selected.primarySkill]}</dd></div><div><dt>Kỹ năng phụ</dt><dd>{selected.applicableSkills.filter((entry) => entry !== selected.primarySkill).map((entry) => SKILL_LABELS[entry]).join(", ") || "Không có"}</dd></div><div><dt>Kiểu trả lời</dt><dd>{responseModeLabel(selected.responseMode)}</dd></div><div><dt>Phiên bản</dt><dd>v{selected.version}</dd></div><div><dt>Ngày tạo</dt><dd>{formatDate(selected.createdAt)}</dd></div><div><dt>Cập nhật</dt><dd>{formatDate(selected.updatedAt)}</dd></div></dl></section>
        <section className="qfm-detail-section"><h3>Thành phần trả lời <span>{selected.componentSchema?.length ?? 0}</span></h3>{selected.componentSchema?.length ? <ol className="qfm-detail-components">{selected.componentSchema.map((component, index) => <li key={component.id}><b>{index + 1}. {component.label}</b><span>{COMPONENT_LABELS[component.type]}{component.required ? " · Bắt buộc" : " · Không bắt buộc"}</span></li>)}</ol> : <p className="qfm-detail-muted">Chưa cấu hình thành phần.</p>}</section>
        <section className="qfm-detail-section"><h3>Media</h3><div className="qfm-detail-badges">{selected.mediaConfig?.image?.enabled && <span><ImageIcon size={14} />Hình ảnh{selected.mediaConfig.image?.required ? " · Bắt buộc" : ""}</span>}{selected.mediaConfig?.audio?.enabled && <span><AudioLines size={14} />Audio{selected.mediaConfig.audio?.required ? " · Bắt buộc" : ""}</span>}{selected.mediaConfig?.recordingRequired && <span><AudioLines size={14} />Yêu cầu ghi âm</span>}{!selected.mediaConfig?.image?.enabled && !selected.mediaConfig?.audio?.enabled && !selected.mediaConfig?.recordingRequired && <small>Không yêu cầu media</small>}</div></section>
        <section className="qfm-detail-section"><h3>Chấm điểm</h3><p>{gradingLabel(selected)}</p>{selected.gradingConfig?.automaticMethod && <small>{selected.gradingConfig.automaticMethod.replaceAll("_", " ")} · {selected.gradingConfig.caseSensitive ? "Phân biệt hoa thường" : "Không phân biệt hoa thường"}</small>}{selected.gradingConfig?.rubric?.length > 0 && <ul>{selected.gradingConfig.rubric.map((criterion, index) => <li key={index}>{criterion.criterion || `Tiêu chí ${index + 1}`} · {criterion.points} điểm</li>)}</ul>}</section>
        <section className="qfm-detail-usage"><Users size={18} /><div><b>{selected.usageCount} câu hỏi đang sử dụng</b><small>{selected.usageCount ? "Cấu hình đã dùng được quản lý theo phiên bản." : "Chưa được dùng trong kho câu hỏi."}</small></div>{selected.usageCount > 0 && <button type="button" className="qfm-usage-toggle" onClick={() => void toggleUsage(selected)}>{usageFormatId === selected.id ? "Ẩn câu hỏi" : "Xem câu hỏi"}</button>}</section>
        {usageFormatId === selected.id && <section className="qfm-usage-list" aria-live="polite">{usageLoading ? <p><LoaderCircle className="qfm-spin" size={15} /> Đang tải câu hỏi…</p> : usageError ? <p role="alert">{usageError}</p> : usageQuestions.length ? <><ul>{usageQuestions.map((question) => <li key={question.id}><b>{question.formTitle || `Đề ${question.formNo}`} · {question.sectionTitle || question.sectionCode} · Câu {question.itemNo}</b><span>{question.promptText || "(Chưa có nội dung câu hỏi)"}</span><small>Phiên bản dạng câu hỏi v{question.questionFormatVersion ?? 1}</small></li>)}</ul>{usageTotal > usageQuestions.length && <small>Hiển thị {usageQuestions.length} trong {usageTotal} câu hỏi.</small>}</> : <p>Không tìm thấy câu hỏi đang sử dụng dạng này.</p>}</section>}
      </div><footer className="qfm-detail-actions"><button type="button" className="secondary-button" onClick={() => openPreview(selected)}><Eye size={15} />Xem trước</button><button type="button" className="secondary-button" onClick={() => { setSelected(null); setPreviewOnly(false); setBuilderInitial({ ...selected }); }}><Settings2 size={15} />Chỉnh sửa</button><button type="button" className="secondary-button" onClick={() => openClone(selected)}><Copy size={15} />Nhân bản</button><button type="button" className="primary-button" onClick={() => void setFormatStatus(selected, selected.status === "ACTIVE" ? "INACTIVE" : "ACTIVE")}><Archive size={15} />{selected.status === "ACTIVE" ? "Ngừng dùng" : "Kích hoạt"}</button></footer></aside></div>, drawerPortalTarget)}
    </div>}
  </WorkspacePageFrame>;
}
